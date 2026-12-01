import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { orderStore } from "@/lib/orders";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { verifyOrderAccessToken } from "@/lib/order-auth";
import {
  fetchRazorpayOrderPayments,
  captureRazorpayPayment,
  isRazorpayConfigured,
} from "@/lib/razorpay";
import {
  confirmOrderPaymentAtomic,
  markOrderPaymentFailedAtomic,
} from "@/lib/payment-fulfillment";
import { publishAdminOrderEvent } from "@/lib/ably";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  orderId: z.string().min(1),
  accessToken: z.string().optional(),
});

/**
 * POST /api/razorpay/reconcile
 * Server-side payment reconciliation for uncertain/delayed mobile UPI/GPay checkouts.
 */
export async function POST(req: NextRequest) {
  const limiter = rateLimit(req, { limit: 15, windowMs: 60000, endpointKey: "razorpay-reconcile" });
  if (!limiter.allowed && limiter.response) {
    return limiter.response;
  }

  try {
    const json = await req.json();
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Invalid request." }, { status: 400 });
    }

    const { orderId, accessToken } = parsed.data;
    const isAdmin = Boolean(await getAuthenticatedAdmin(req));
    if (!isAdmin && !verifyOrderAccessToken(orderId, accessToken)) {
      return NextResponse.json({ success: false, error: "Unauthorized order access." }, { status: 403 });
    }

    const order = await orderStore.get(orderId);
    if (!order) {
      return NextResponse.json({ success: false, error: "Order not found." }, { status: 404 });
    }

    if (order.paymentStatus === "PAID") {
      return NextResponse.json({
        success: true,
        orderStatus: order.orderStatus,
        paymentStatus: "PAID",
        razorpayPaymentId: order.razorpayPaymentId,
      });
    }

    if (!order.razorpayOrderId || !isRazorpayConfigured()) {
      return NextResponse.json({
        success: true,
        orderStatus: order.orderStatus,
        paymentStatus: order.paymentStatus,
      });
    }

    const attempts = await fetchRazorpayOrderPayments(order.razorpayOrderId);
    const expectedPaise = Math.round(order.total * 100);

    // 1. Check for a captured payment first
    let captured = attempts.find(
      (p) => p.status === "captured" && Math.abs(p.amount - expectedPaise) <= 1 && p.currency === "INR"
    );

    // 2. If an authorized payment exists, capture it safely
    if (!captured) {
      const authorized = attempts.find(
        (p) => p.status === "authorized" && Math.abs(p.amount - expectedPaise) <= 1 && p.currency === "INR"
      );
      if (authorized) {
        const cap = await captureRazorpayPayment(authorized.id, expectedPaise, "INR");
        if (cap.status === "captured") {
          captured = cap;
        }
      }
    }

    if (captured) {
      const res = await confirmOrderPaymentAtomic({
        orderNumber: order.id,
        razorpayOrderId: order.razorpayOrderId,
        razorpayPaymentId: captured.id,
        paymentAmountPaise: captured.amount,
        paymentCurrency: captured.currency,
      });
      if (!res.alreadyPaid) {
        void publishAdminOrderEvent("order.paid", { orderId: order.id, status: "CONFIRMED" });
      }
      return NextResponse.json({
        success: true,
        orderStatus: "CONFIRMED",
        paymentStatus: "PAID",
        razorpayPaymentId: captured.id,
        reconciled: true,
      });
    }

    // 3. Only mark PAYMENT_FAILED if there are failed attempts and NO pending/created/authorized ones
    const hasPendingAttempt = attempts.some(
      (p) => p.status === "created" || p.status === "authorized"
    );
    const failedAttempt = attempts.find((p) => p.status === "failed");

    if (!hasPendingAttempt && failedAttempt) {
      await markOrderPaymentFailedAtomic({
        orderNumber: order.id,
        razorpayOrderId: order.razorpayOrderId,
        razorpayPaymentId: failedAttempt.id,
        failureReason: failedAttempt.error_description || "Payment failed at gateway",
      });
      return NextResponse.json({
        success: true,
        orderStatus: order.orderStatus,
        paymentStatus: "PAYMENT_FAILED",
        failureReason: failedAttempt.error_description || "Payment failed",
      });
    }

    // Still uncertain/in-progress — keep PENDING
    return NextResponse.json({
      success: true,
      pending: true,
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentStatus,
    });
  } catch (err) {
    console.error("[POST /api/razorpay/reconcile] error:", err);
    return NextResponse.json(
      { success: false, error: "Could not reconcile payment status." },
      { status: 500 }
    );
  }
}
