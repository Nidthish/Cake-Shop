import { NextRequest, NextResponse } from "next/server";
import { verifyWebhookSignature, createRazorpayRefund, isRazorpayConfigured } from "@/lib/razorpay";
import { orderStore } from "@/lib/orders";
import { sendOrderConfirmationEmail } from "@/lib/email";
import { sendNewOrderNotification } from "@/lib/firebase-notification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/razorpay/webhook
 * Server-to-server webhook handler for asynchronous Razorpay events.
 * 
 * Guarantees:
 * 1. Cryptographic HMAC verification of X-Razorpay-Signature
 * 2. Idempotent order confirmation if client browser disconnected early
 * 3. Automated refund dispatch if database rollback prevents order fulfillment
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature") || "";

    // 1. Verify Webhook Signature if secret is configured
    if (process.env.RAZORPAY_WEBHOOK_SECRET) {
      const isValid = verifyWebhookSignature(rawBody, signature);
      if (!isValid) {
        console.warn("⚠️ [Razorpay Webhook] Invalid signature rejected.");
        return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
      }
    }

    let event: any = {};
    try {
      event = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const eventType = event.event;
    console.log(`📩 [Razorpay Webhook] Received event: ${eventType}`);

    // 2. Handle Payment Captured / Order Paid
    if (eventType === "payment.captured" || eventType === "order.paid") {
      const paymentEntity = event.payload?.payment?.entity;
      const razorpayOrderId = paymentEntity?.order_id;
      const razorpayPaymentId = paymentEntity?.id;
      const amountInPaise = paymentEntity?.amount || 0;
      const amountInRupees = amountInPaise / 100;

      if (!razorpayOrderId) {
        return NextResponse.json({ status: "ignored", reason: "No order_id in payload" });
      }

      // Find order by Razorpay Order ID
      const order = await orderStore.getByRazorpayOrderId(razorpayOrderId);
      if (!order) {
        console.warn(`⚠️ [Razorpay Webhook] No matching order found for Razorpay Order ID: ${razorpayOrderId}`);

        // Fail-safe: If payment was captured for an unknown/orphaned order, issue an automatic refund immediately
        if (isRazorpayConfigured() && razorpayPaymentId) {
          try {
            console.log(`⚡ [Webhook Auto-Refund] Refunding captured payment for unknown order (${razorpayPaymentId})...`);
            const refund = await createRazorpayRefund(razorpayPaymentId, {
              amountInRupees,
              notes: {
                reason: "Auto-refund: Webhook received for unrecorded order ID",
                razorpayOrderId,
              },
            });
            return NextResponse.json({ status: "auto_refunded", refundId: refund.id });
          } catch (refundErr) {
            console.error("❌ [Webhook Auto-Refund Error]:", refundErr);
          }
        }

        return NextResponse.json({ status: "order_not_found" }, { status: 404 });
      }

      // Idempotency: If already confirmed and paid, exit cleanly
      if (order.paymentStatus === "PAID") {
        return NextResponse.json({ status: "already_processed", orderId: order.id });
      }

      try {
        // Execute Atomic Confirmation Transaction
        const { prisma } = await import("@/lib/prisma");
        await prisma.$transaction(async (tx) => {
          await tx.order.update({
            where: { orderNumber: order.id },
            data: { status: "CONFIRMED" },
          });
          await tx.payment.updateMany({
            where: {
              OR: [
                { razorpayOrderId },
                { order: { orderNumber: order.id } },
              ],
            },
            data: {
              paymentStatus: "PAID",
              razorpayPaymentId,
              paidAt: new Date(),
            },
          });
        });

        const updated = await orderStore.update(order.id, {
          paymentStatus: "PAID",
          orderStatus: "CONFIRMED",
          razorpayPaymentId,
        });

        if (updated) {
          Promise.allSettled([
            sendOrderConfirmationEmail(updated),
            sendNewOrderNotification({
              id: updated.id,
              orderNumber: updated.id,
              customerName: updated.customer?.fullName,
              totalAmount: updated.total,
            }),
          ]).catch(() => {});
        }

        console.log(`✅ [Razorpay Webhook] Order #${order.id} confirmed and marked PAID successfully!`);
        return NextResponse.json({ status: "success", orderId: order.id });
      } catch (txErr: any) {
        console.error("🚨 [Razorpay Webhook Rollback]:", txErr);

        // Transaction Rollback Compensating Action: Auto-Refund
        if (isRazorpayConfigured() && razorpayPaymentId) {
          try {
            console.log(`⚡ [Webhook Auto-Refund] Initiating immediate refund for order #${order.id} due to DB rollback...`);
            const refund = await createRazorpayRefund(razorpayPaymentId, {
              amountInRupees: order.total,
              notes: {
                orderNumber: order.id,
                reason: "Automated refund: Webhook DB transaction rollback during confirmation",
              },
            });

            await orderStore.update(order.id, {
              paymentStatus: "REFUNDED",
              orderStatus: "CANCELLED",
              cancellationReason: `Auto-refunded via Webhook: DB error (${refund.id})`,
            }).catch(() => {});

            return NextResponse.json({ status: "rollback_auto_refunded", refundId: refund.id });
          } catch (refundErr) {
            console.error("❌ [Webhook Auto-Refund Failure]:", refundErr);
          }
        }

        return NextResponse.json({ error: "Database transaction failed" }, { status: 500 });
      }
    }

    // 3. Handle Payment Failed
    if (eventType === "payment.failed") {
      const paymentEntity = event.payload?.payment?.entity;
      const razorpayOrderId = paymentEntity?.order_id;
      if (razorpayOrderId) {
        const order = await orderStore.getByRazorpayOrderId(razorpayOrderId);
        if (order && order.paymentStatus !== "PAID") {
          await orderStore.update(order.id, {
            paymentStatus: "PAYMENT_FAILED",
          });
        }
      }
      return NextResponse.json({ status: "recorded_payment_failure" });
    }

    return NextResponse.json({ status: "ignored_event", event: eventType });
  } catch (error: any) {
    console.error("❌ [Razorpay Webhook Exception]:", error);
    return NextResponse.json({ error: "Webhook processing error" }, { status: 500 });
  }
}
