import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyPaymentSignature, createRazorpayRefund, isRazorpayConfigured } from "@/lib/razorpay";
import { orderStore } from "@/lib/orders";
import { sendOrderConfirmationEmail } from "@/lib/email";
import { sendNewOrderNotification } from "@/lib/firebase-notification";
import type { ApiError } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({
  orderId: z.string().min(1),
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

import { rateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const limiter = rateLimit(req, { limit: 10, windowMs: 60000, endpointKey: "razorpay-verify" });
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

    const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } =
      parsed.data;

    const order = await orderStore.get(orderId);
    if (!order) {
      return NextResponse.json<ApiError>(
        { success: false, error: "Order not found.", code: "ORDER_NOT_FOUND" },
        { status: 404 }
      );
    }

    // The Razorpay order id returned by checkout must match the one we
    // created server-side for this order — prevents an attacker from
    // pairing a valid signature for a *different*, cheaper order.
    if (order.razorpayOrderId !== razorpay_order_id) {
      return NextResponse.json<ApiError>(
        { success: false, error: "Order/payment mismatch.", code: "ORDER_MISMATCH" },
        { status: 400 }
      );
    }

    // Idempotency: if this order was already verified & paid (e.g. the
    // browser retried after a network hiccup), don't reprocess — just
    // confirm success again without creating side effects twice.
    if (order.paymentStatus === "PAID") {
      return NextResponse.json({
        success: true,
        orderId: order.id,
        alreadyProcessed: true,
      });
    }

    const isValid = verifyPaymentSignature({
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    });

    if (!isValid) {
      await orderStore.update(orderId, {
        paymentStatus: "PAYMENT_FAILED",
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

    let updated: any = null;
    try {
      // Execute Atomic Database Transaction to mark Order CONFIRMED and Payment PAID
      const { prisma } = await import("@/lib/prisma");
      await prisma.$transaction(
        async (tx) => {
          // 1. Update Order status
          await tx.order.update({
            where: { orderNumber: orderId },
            data: { status: "CONFIRMED" },
          });

          // 2. Update Payment record
          await tx.payment.updateMany({
            where: {
              OR: [
                { razorpayOrderId: razorpay_order_id },
                { order: { orderNumber: orderId } },
              ],
            },
            data: {
              paymentStatus: "PAID",
              razorpayPaymentId: razorpay_payment_id,
              paidAt: new Date(),
            },
          });
        },
        { timeout: 10000 }
      );

      updated = await orderStore.update(orderId, {
        paymentStatus: "PAID",
        orderStatus: "CONFIRMED",
        razorpayPaymentId: razorpay_payment_id,
      });
    } catch (dbError: any) {
      console.error("🚨 [Payment Confirmation Rollback]:", dbError);

      // --- CRITICAL FAIL-SAFE: AUTOMATIC INSTANT RAZORPAY REFUND ---
      // If the customer was charged by Razorpay (signature verified) BUT the database transaction
      // encountered an unrecoverable failure / rollback, immediately refund the customer's money!
      if (isRazorpayConfigured()) {
        try {
          console.log(`⚡ [Auto-Refund] Initiating immediate Razorpay refund for Payment ID ${razorpay_payment_id} (Amount: ₹${order.total})...`);
          const refund = await createRazorpayRefund(razorpay_payment_id, {
            amountInRupees: order.total,
            notes: {
              orderNumber: order.id,
              reason: "Automated refund: Database transaction failed during order confirmation",
            },
            speed: "optimum",
          });

          console.log(`✅ [Auto-Refund Success] Refund ID: ${refund.id}`);

          // Mark payment record as refunded
          await orderStore.update(orderId, {
            paymentStatus: "REFUNDED",
            orderStatus: "CANCELLED",
            cancellationReason: `Auto-refunded: DB transaction error (${refund.id})`,
          }).catch(() => {});

          return NextResponse.json({
            success: false,
            error: `Your payment of ₹${order.total} was debited by your bank, but our order confirmation system experienced a temporary database error. A full refund has been automatically initiated to your original payment method (Refund ID: ${refund.id}).`,
            code: "TRANSACTION_ROLLBACK_AUTO_REFUNDED",
            refundId: refund.id,
            orderId: order.id,
          }, { status: 409 });
        } catch (refundErr: any) {
          console.error("🚨 [Auto-Refund Critical Failure]:", refundErr);
        }
      }

      return NextResponse.json<ApiError>(
        {
          success: false,
          error: "Order confirmation failed after payment. Our team will verify and reconcile your transaction.",
          code: "ORDER_CONFIRMATION_FAILED",
        },
        { status: 500 }
      );
    }

    if (updated) {
      // Trigger automatic receipt & invoice email and FCM push notification (awaited with timeout to prevent serverless freeze)
      try {
        await Promise.race([
          Promise.allSettled([
            sendOrderConfirmationEmail(updated),
            sendNewOrderNotification({
              id: updated.id,
              orderNumber: updated.id,
              customerName: updated.customer?.fullName,
              totalAmount: updated.total,
            }),
          ]),
          new Promise((resolve) => setTimeout(resolve, 3500)),
        ]);
      } catch (err) {
        console.error("⚠️ [Notification Trigger Notice] Failed to send order confirmation/notification:", err);
      }
    }

    return NextResponse.json({
      success: true,
      orderId: updated ? updated.id : order.id,
      alreadyProcessed: false,
    });
  } catch (err) {
    console.error("[verify-payment] error:", err);
    return NextResponse.json<ApiError>(
      { success: false, error: "Could not verify payment. Please contact support.", code: "SERVER_ERROR" },
      { status: 500 }
    );
  }
}
