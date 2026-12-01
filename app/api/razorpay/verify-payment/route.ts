import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  verifyPaymentSignature,
  fetchRazorpayPayment,
  captureRazorpayPayment,
} from "@/lib/razorpay";
import { orderStore } from "@/lib/orders";
import { rateLimit } from "@/lib/rate-limit";
import { publishAdminOrderEvent } from "@/lib/ably";
import {
  confirmOrderPaymentAtomic,
  markOrderPaymentFailedAtomic,
} from "@/lib/payment-fulfillment";
import type { ApiError } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({
  orderId: z.string().min(1),
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const limiter = rateLimit(req, { limit: 15, windowMs: 60000, endpointKey: "razorpay-verify" });
  if (!limiter.allowed && limiter.response) {
    return limiter.response;
  }

  try {
    const json = await req.json();
    const parsed = requestSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json<ApiError>(
        { success: false, error: "Malformed payment verification request.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;

    const order = await orderStore.get(orderId);
    if (!order) {
      return NextResponse.json<ApiError>(
        { success: false, error: "Order not found.", code: "ORDER_NOT_FOUND" },
        { status: 404 }
      );
    }

    // Ownership / association check: the Razorpay order ID must match our DB record
    if (order.razorpayOrderId !== razorpay_order_id) {
      return NextResponse.json<ApiError>(
        { success: false, error: "Order/payment mismatch.", code: "ORDER_MISMATCH" },
        { status: 400 }
      );
    }

    // Idempotency: if already verified & paid, return success without side effects
    if (order.paymentStatus === "PAID") {
      return NextResponse.json({
        success: true,
        orderId: order.id,
        alreadyProcessed: true,
      });
    }

    // 1. Cryptographic HMAC-SHA256 signature verification
    const isValid = verifyPaymentSignature({
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    });

    if (!isValid) {
      await markOrderPaymentFailedAtomic({
        orderNumber: orderId,
        razorpayOrderId: razorpay_order_id,
        failureReason: "Invalid Razorpay payment signature",
      });
      return NextResponse.json<ApiError>(
        {
          success: false,
          error: "Payment signature verification failed. This payment could not be confirmed.",
          code: "INVALID_SIGNATURE",
        },
        { status: 400 }
      );
    }

    // 2. Server-side Razorpay payment fetch to verify capture, amount, currency & order_id
    const expectedPaise = Math.round(order.total * 100);
    let rzpPayment;
    try {
      rzpPayment = await fetchRazorpayPayment(razorpay_payment_id);
      if (rzpPayment.status === "authorized") {
        rzpPayment = await captureRazorpayPayment(razorpay_payment_id, expectedPaise, "INR");
      }
    } catch (fetchErr) {
      console.warn("[verify-payment] Razorpay fetch/capture uncertain:", fetchErr);
      // Uncertain state (network/API timeout) — never mark failed; let webhook/reconcile confirm
      return NextResponse.json(
        {
          success: false,
          pending: true,
          orderId: order.id,
          code: "VERIFICATION_PENDING",
          error: "Payment verification in progress. Please do not pay again.",
        },
        { status: 202 }
      );
    }

    if (rzpPayment.order_id && rzpPayment.order_id !== razorpay_order_id) {
      return NextResponse.json<ApiError>(
        { success: false, error: "Payment does not belong to this order.", code: "ORDER_MISMATCH" },
        { status: 400 }
      );
    }

    if (rzpPayment.status === "failed") {
      await markOrderPaymentFailedAtomic({
        orderNumber: orderId,
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
        failureReason: rzpPayment.error_description || "Payment failed at gateway",
      });
      return NextResponse.json<ApiError>(
        {
          success: false,
          error: rzpPayment.error_description || "Payment failed.",
          code: "PAYMENT_FAILED",
        },
        { status: 400 }
      );
    }

    if (rzpPayment.status !== "captured") {
      return NextResponse.json(
        {
          success: false,
          pending: true,
          orderId: order.id,
          code: "PAYMENT_PENDING",
          error: "Payment verification in progress. Please do not pay again.",
        },
        { status: 202 }
      );
    }

    // 3. Atomic DB confirmation & single-delivery email
    const result = await confirmOrderPaymentAtomic({
      orderNumber: orderId,
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
      paymentAmountPaise: rzpPayment.amount,
      paymentCurrency: rzpPayment.currency,
    });

    if (!result.alreadyPaid) {
      void publishAdminOrderEvent("order.paid", { orderId: order.id, status: "CONFIRMED" });
    }

    return NextResponse.json({
      success: true,
      orderId: order.id,
      alreadyProcessed: result.alreadyPaid,
    });
  } catch (err) {
    console.error("[verify-payment] error:", err);
    return NextResponse.json<ApiError>(
      {
        success: false,
        error: "Could not verify payment right now. Your payment will be reconciled automatically.",
        code: "SERVER_ERROR",
      },
      { status: 500 }
    );
  }
}
