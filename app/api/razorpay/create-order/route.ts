import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { priceOrder, PricingError } from "@/lib/pricing";
import { getRazorpayClient, getRazorpayPublicKeyId, isRazorpayConfigured } from "@/lib/razorpay";
import { orderStore, generateOrderId, generateDeliveryOtp } from "@/lib/orders";
import { validateDeliverySchedule } from "@/lib/preparation-time";
import type { CreateOrderResponse, ApiError, Order } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        weight: z.string().min(1),
        quantity: z.number().int().min(1).max(50),
        eggPreference: z.enum(["eggless", "egg"]).optional(),
        cakeMessage: z.string().optional(),
        offer: z.string().optional(),
      })
    )
    .min(1, "Cart cannot be empty."),
  customer: z.object({
    fullName: z.string().trim().min(2, "Full name is required."),
    phone: z
      .string()
      .trim()
      .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number."),
    email: z.string().trim().email("Enter a valid email address."),
  }),
  address: z.object({
    street: z.string().trim().min(5, "Enter your full delivery address."),
    city: z.string().trim().min(2, "City is required."),
    pincode: z.string().trim().regex(/^\d{6}$/, "Enter a valid 6-digit pincode."),
  }),
  schedule: z.object({
    date: z.string().trim().min(1, "Delivery date is required."),
    timeSlot: z.string().trim().min(1, "Delivery time slot is required."),
  }),
  cakeMessage: z.string().trim().optional(),
  specialInstructions: z.string().trim().optional(),
  deliveryNotes: z.string().trim().optional(),
  idempotencyKey: z.string().trim().optional(),
});

import { rateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const limiter = rateLimit(req, { limit: 10, windowMs: 60000, endpointKey: "razorpay-create" });
  if (!limiter.allowed && limiter.response) {
    return limiter.response;
  }

  try {
    const json = await req.json();
    const parsed = requestSchema.safeParse(json);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json<ApiError>(
        {
          success: false,
          error: firstIssue?.message ?? "Invalid request.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const { items, customer, address, schedule, idempotencyKey } = parsed.data;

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

    // Idempotency: if this exact checkout attempt already created an order,
    // return the existing order instead of creating a duplicate.
    if (idempotencyKey) {
      const existing = await orderStore.getByIdempotencyKey(idempotencyKey);
      if (existing && existing.razorpayOrderId) {
        return NextResponse.json<CreateOrderResponse>({
          success: true,
          orderId: existing.id,
          razorpayOrderId: existing.razorpayOrderId,
          amount: Math.round(existing.total * 100),
          currency: "INR",
          keyId: getRazorpayPublicKeyId(),
        });
      }
    }

    // ── Server-side price computation — the browser's numbers are ignored ──
    let priced;
    try {
      priced = await priceOrder(items);
    } catch (err) {
      if (err instanceof PricingError) {
        return NextResponse.json<ApiError>(
          { success: false, error: err.message, code: err.code },
          { status: 422 }
        );
      }
      throw err;
    }

    const orderId = generateOrderId();
    const amountInPaise = Math.round(priced.total * 100);

    if (!isRazorpayConfigured()) {
      return NextResponse.json<ApiError>(
        {
          success: false,
          error:
            "Razorpay API credentials (RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET) are not configured yet in .env (placeholder values detected). Please select Cash on Delivery (COD) or provide valid Razorpay keys.",
          code: "RAZORPAY_NOT_CONFIGURED",
        },
        { status: 400 }
      );
    }

    const razorpay = getRazorpayClient();
    const razorpayOrder = await razorpay.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: orderId,
      notes: {
        orderId,
        customerName: customer.fullName,
        customerPhone: customer.phone,
      },
    });

    const now = new Date().toISOString();
    const cleanInstructions = parsed.data.specialInstructions || parsed.data.deliveryNotes;
    const order: Order = {
      id: orderId,
      items: priced.lineItems.map((item, idx) => {
        const isEggless = items[idx]?.eggPreference === "eggless" || Boolean(item.isEggless);
        return {
          ...item,
          isEggless,
          eggPreference: (items[idx]?.eggPreference === "egg" ? "egg" : "eggless") as "eggless" | "egg",
          offer: items[idx]?.offer || item.offer || undefined,
          cakeMessage: items[idx]?.cakeMessage || parsed.data.cakeMessage,
        };
      }),
      customer,
      address,
      schedule,
      subtotal: priced.subtotal,
      sgst: priced.sgst,
      cgst: priced.cgst,
      tax: priced.tax,
      deliveryFee: priced.deliveryFee,
      total: priced.total,
      orderStatus: "PENDING",
      paymentStatus: "PAYMENT_INITIATED",
      razorpayOrderId: razorpayOrder.id,
      deliveryOtp: generateDeliveryOtp(),
      deliveryOtpVerified: false,
      cakeMessage: parsed.data.cakeMessage,
      specialInstructions: cleanInstructions,
      createdAt: now,
      updatedAt: now,
    };

    await orderStore.create(order);
    if (idempotencyKey) {
      await orderStore.registerIdempotencyKey(idempotencyKey, orderId);
    }

    return NextResponse.json<CreateOrderResponse>({
      success: true,
      orderId,
      razorpayOrderId: razorpayOrder.id,
      amount: amountInPaise,
      currency: "INR",
      keyId: getRazorpayPublicKeyId(),
    });
  } catch (err: any) {
    console.error("[create-order] error:", err);
    if (
      err instanceof PricingError ||
      err?.name === "OrderConcurrencyError" ||
      err?.code === "SLOT_CAPACITY_EXCEEDED" ||
      err?.code === "VARIANT_UNAVAILABLE" ||
      err?.code === "PRODUCT_UNAVAILABLE"
    ) {
      return NextResponse.json<ApiError>(
        { success: false, error: err.message, code: err.code || "CONCURRENCY_ERROR" },
        { status: 400 }
      );
    }
    const message =
      err instanceof Error && err.message.includes("environment variable")
        ? err.message
        : "Could not create order. Please try again.";
    return NextResponse.json<ApiError>(
      { success: false, error: message, code: "SERVER_ERROR" },
      { status: 500 }
    );
  }
}
