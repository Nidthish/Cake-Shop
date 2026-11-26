import { NextRequest, NextResponse } from "next/server";
import { priceOrder, PricingError, COD_MIN_SUBTOTAL } from "@/lib/pricing";
import { orderStore, generateOrderId, generateDeliveryOtp } from "@/lib/orders";
import { sendOrderConfirmationEmail } from "@/lib/email";
import { sendNewOrderNotification } from "@/lib/firebase-notification";
import { validateDeliverySchedule } from "@/lib/preparation-time";
import type { Order, ApiError } from "@/types";

import { rateLimit, sanitizeString } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  // Rate limiting defense: max 10 requests per minute per IP
  const limiter = rateLimit(req, { limit: 10, windowMs: 60000, endpointKey: "orders-place" });
  if (!limiter.allowed && limiter.response) {
    return limiter.response;
  }

  try {
    const body = await req.json();
    const { items, customer, address, schedule, cakeMessage, specialInstructions, deliveryNotes, paymentMethod } = body;

    // Validate customer details
    if (!customer?.fullName?.trim() || !customer?.phone?.trim() || !customer?.email?.trim()) {
      return NextResponse.json<ApiError>(
        { success: false, error: "Complete customer name, mobile phone, and email are required." },
        { status: 400 }
      );
    }

    // Validate delivery address
    if (!address?.street?.trim() || !address?.city?.trim() || !address?.pincode?.trim()) {
      return NextResponse.json<ApiError>(
        { success: false, error: "Complete street address, city, and pincode are required." },
        { status: 400 }
      );
    }

    // Validate delivery schedule
    if (!schedule?.date || !schedule?.timeSlot) {
      return NextResponse.json<ApiError>(
        { success: false, error: "Delivery date and time slot selection are required." },
        { status: 400 }
      );
    }

    // Enforce 24-hour lead time for 1st Birthday, Wedding, and Eggless cakes (or 1h for normal fresh bakes)
    const scheduleCheck = validateDeliverySchedule(
      { date: schedule.date, timeSlot: schedule.timeSlot },
      items
    );
    if (!scheduleCheck.isValid) {
      return NextResponse.json<ApiError>(
        {
          success: false,
          error: scheduleCheck.error || "Selected delivery schedule is invalid.",
          code: "INVALID_SCHEDULE",
        },
        { status: 400 }
      );
    }

    // Calculate authoritative price breakdown on server from live DB/cache (validates MIN_ORDER_SUBTOTAL of 300)
    const priced = await priceOrder(items);
    const orderId = generateOrderId();
    const deliveryOtp = generateDeliveryOtp();
    const chosenPaymentMethod = paymentMethod === "DIRECT" ? "DIRECT" : "COD";

    // Cash on Delivery is strictly restricted to orders of ₹1,000 or above
    if (chosenPaymentMethod === "COD" && priced.subtotal < COD_MIN_SUBTOTAL) {
      return NextResponse.json<ApiError>(
        {
          success: false,
          error: `Cash on Delivery is only available for purchases above ₹${COD_MIN_SUBTOTAL}. Please pay online via UPI / GPay / Card or add more items.`,
          code: "COD_THRESHOLD_NOT_MET",
        },
        { status: 400 }
      );
    }

    const cleanCakeMessage = sanitizeString(cakeMessage);
    const cleanSpecialInstructions = sanitizeString(specialInstructions || deliveryNotes);

    const order: Order = {
      id: orderId,
      items: priced.lineItems.map((item, idx) => {
        const isEggless = items[idx]?.eggPreference === "eggless" || Boolean(item.isEggless);
        return {
          ...item,
          isEggless,
          eggPreference: items[idx]?.eggPreference || item.eggPreference || (isEggless ? "eggless" : "egg"),
          offer: items[idx]?.offer || item.offer || undefined,
          cakeMessage: sanitizeString(items[idx]?.cakeMessage || cleanCakeMessage),
        };
      }),
      customer: {
        fullName: sanitizeString(customer.fullName),
        phone: sanitizeString(customer.phone),
        email: sanitizeString(customer.email),
      },
      address: {
        street: sanitizeString(address.street),
        city: sanitizeString(address.city),
        pincode: sanitizeString(address.pincode),
      },
      schedule: {
        date: sanitizeString(schedule.date),
        timeSlot: sanitizeString(schedule.timeSlot),
      },
      subtotal: priced.subtotal,
      sgst: priced.sgst,
      cgst: priced.cgst,
      tax: priced.tax,
      deliveryFee: priced.deliveryFee,
      total: priced.total,
      orderStatus: "CONFIRMED",
      paymentStatus: chosenPaymentMethod === "DIRECT" ? "PAID" : "PENDING",
      paymentMethod: chosenPaymentMethod,
      deliveryOtp: deliveryOtp,
      deliveryOtpVerified: false,
      cakeMessage: cleanCakeMessage || undefined,
      specialInstructions: cleanSpecialInstructions || undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Store in OrderStore (Memory & Neon Database)
    await orderStore.create(order);

    // Trigger real-time customer email confirmation & FCM push notification (awaited with timeout to prevent serverless freeze)
    try {
      await Promise.race([
        Promise.allSettled([
          sendOrderConfirmationEmail(order),
          sendNewOrderNotification({
            id: order.id,
            orderNumber: order.id,
            customerName: order.customer.fullName,
            totalAmount: order.total,
          }),
        ]),
        new Promise((resolve) => setTimeout(resolve, 3500)),
      ]);
    } catch (err) {
      console.error("❌ Failed to send notifications:", err);
    }

    console.log(`✅ [Direct Order API] Order ${order.id} placed successfully for ${customer.email}`);

    return NextResponse.json({
      success: true,
      orderId: order.id,
      order,
    });
  } catch (error: any) {
    if (
      error instanceof PricingError ||
      error?.name === "OrderConcurrencyError" ||
      error?.code === "SLOT_CAPACITY_EXCEEDED" ||
      error?.code === "VARIANT_UNAVAILABLE" ||
      error?.code === "PRODUCT_UNAVAILABLE"
    ) {
      return NextResponse.json<ApiError>(
        { success: false, error: error.message, code: error.code || "CONCURRENCY_ERROR" },
        { status: 400 }
      );
    }

    console.error("❌ Order placement error:", error);
    return NextResponse.json<ApiError>(
      { success: false, error: "Failed to place order. Please try again." },
      { status: 500 }
    );
  }
}
