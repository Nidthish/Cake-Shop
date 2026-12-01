import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { priceOrder, PricingError } from "@/lib/pricing";
import {
  getRazorpayClient,
  getRazorpayDiagnostics,
  getRazorpayPublicKeyId,
  isRazorpayConfigured,
} from "@/lib/razorpay";
import { orderStore, generateOrderId, generateDeliveryOtp } from "@/lib/orders";
import { validateDeliverySchedule } from "@/lib/preparation-time";
import { prisma } from "@/lib/prisma";
import { createOrderAccessToken, verifyOrderAccessToken } from "@/lib/order-auth";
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
  retryOrderId: z.string().trim().optional(),
  retryAccessToken: z.string().trim().optional(),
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

    const { items, customer, address, schedule, idempotencyKey, retryOrderId, retryAccessToken } = parsed.data;

    // Retry flow for an existing failed/pending order (never creates a duplicate order)
    if (retryOrderId) {
      if (!verifyOrderAccessToken(retryOrderId, retryAccessToken)) {
        return NextResponse.json<ApiError>(
          { success: false, error: "Unauthorized retry request.", code: "UNAUTHORIZED" },
          { status: 403 }
        );
      }
      const dbOrder = await prisma.order.findUnique({
        where: { orderNumber: retryOrderId },
        include: { payment: true },
      });
      if (!dbOrder) {
        return NextResponse.json<ApiError>(
          { success: false, error: "Order not found.", code: "ORDER_NOT_FOUND" },
          { status: 404 }
        );
      }
      if (dbOrder.payment?.paymentStatus === "PAID") {
        return NextResponse.json<ApiError>(
          { success: false, error: "This order has already been paid.", code: "ALREADY_PAID" },
          { status: 409 }
        );
      }
      const retryAmountPaise = Math.round(Number(dbOrder.totalAmount) * 100);
      if (!isRazorpayConfigured()) {
        return NextResponse.json<ApiError>(
          { success: false, error: "Razorpay is not configured.", code: "RAZORPAY_NOT_CONFIGURED" },
          { status: 400 }
        );
      }
      const razorpay = getRazorpayClient();
      const rzpRetryOrder = await razorpay.orders.create({
        amount: retryAmountPaise,
        currency: "INR",
        receipt: `${dbOrder.orderNumber}-R${Date.now().toString().slice(-4)}`,
        notes: { orderId: dbOrder.orderNumber, retry: "true" },
      });
      await prisma.payment.updateMany({
        where: { orderId: dbOrder.id, paymentStatus: { not: "PAID" } },
        data: {
          razorpayOrderId: rzpRetryOrder.id,
          paymentStatus: "INITIATED",
          failureReason: null,
        },
      });
      await orderStore.update(dbOrder.orderNumber, {
        razorpayOrderId: rzpRetryOrder.id,
        paymentStatus: "PAYMENT_INITIATED",
      });
      return NextResponse.json<CreateOrderResponse>({
        success: true,
        orderId: dbOrder.orderNumber,
        razorpayOrderId: rzpRetryOrder.id,
        amount: retryAmountPaise,
        currency: "INR",
        keyId: getRazorpayPublicKeyId(),
        accessToken: createOrderAccessToken(dbOrder.orderNumber),
      });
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

    // Persistent DB Idempotency: if this exact checkout attempt already created an order,
    // return the existing order instead of creating a duplicate (survives Vercel cold starts).
    if (idempotencyKey) {
      const dbExisting = await prisma.order.findUnique({
        where: { idempotencyKey },
        include: { payment: true },
      });
      if (dbExisting && dbExisting.payment?.razorpayOrderId) {
        return NextResponse.json<CreateOrderResponse>({
          success: true,
          orderId: dbExisting.orderNumber,
          razorpayOrderId: dbExisting.payment.razorpayOrderId,
          amount: Math.round(Number(dbExisting.totalAmount) * 100),
          currency: "INR",
          keyId: getRazorpayPublicKeyId(),
          accessToken: createOrderAccessToken(dbExisting.orderNumber),
        });
      }
      const memExisting = await orderStore.getByIdempotencyKey(idempotencyKey);
      if (memExisting && memExisting.razorpayOrderId) {
        return NextResponse.json<CreateOrderResponse>({
          success: true,
          orderId: memExisting.id,
          razorpayOrderId: memExisting.razorpayOrderId,
          amount: Math.round(memExisting.total * 100),
          currency: "INR",
          keyId: getRazorpayPublicKeyId(),
          accessToken: createOrderAccessToken(memExisting.id),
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

    if (!Number.isFinite(amountInPaise) || amountInPaise < 100) {
      return NextResponse.json<ApiError>(
        {
          success: false,
          error: "Order amount must be at least ₹1 (100 paise) for online payment.",
          code: "INVALID_AMOUNT",
        },
        { status: 400 }
      );
    }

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

    const diag = getRazorpayDiagnostics();
    if (!diag.publicKeyMatches) {
      console.warn("[create-order] NEXT_PUBLIC_RAZORPAY_KEY_ID does not match RAZORPAY_KEY_ID:", diag);
    }

    const razorpay = getRazorpayClient();
    let razorpayOrder;
    try {
      razorpayOrder = await razorpay.orders.create({
        amount: amountInPaise,
        currency: "INR",
        receipt: orderId,
        notes: {
          orderId,
          customerName: customer.fullName,
          customerPhone: customer.phone,
        },
      });
    } catch (rzpErr: unknown) {
      const errObj = rzpErr as {
        statusCode?: number;
        error?: { code?: string; description?: string };
      };
      const statusCode = errObj?.statusCode;
      if (statusCode === 401) {
        console.error("[create-order] Razorpay 401 authentication failure:", {
          ...diag,
          errorCode: errObj?.error?.code,
          errorDescription: errObj?.error?.description,
        });
        return NextResponse.json<ApiError>(
          {
            success: false,
            error: "Razorpay authentication failed. Please verify API credentials.",
            code: "RAZORPAY_AUTH_FAILED",
          },
          { status: 401 }
        );
      }
      console.error("[create-order] Razorpay API error:", {
        ...diag,
        statusCode,
        error: errObj?.error || rzpErr,
      });
      return NextResponse.json<ApiError>(
        {
          success: false,
          error: "Payment gateway error while creating order. Please try again.",
          code: "RAZORPAY_API_ERROR",
        },
        { status: 500 }
      );
    }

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
      await prisma.order
        .updateMany({
          where: { orderNumber: orderId, idempotencyKey: null },
          data: { idempotencyKey },
        })
        .catch(() => {});
    }

    return NextResponse.json<CreateOrderResponse>({
      success: true,
      orderId,
      razorpayOrderId: razorpayOrder.id,
      amount: amountInPaise,
      currency: "INR",
      keyId: getRazorpayPublicKeyId(),
      accessToken: createOrderAccessToken(orderId),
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
