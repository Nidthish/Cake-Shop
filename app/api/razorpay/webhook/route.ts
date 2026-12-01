import { NextRequest, NextResponse } from "next/server";
import { verifyWebhookSignature } from "@/lib/razorpay";
import { orderStore } from "@/lib/orders";
import { prisma } from "@/lib/prisma";
import { publishAdminOrderEvent } from "@/lib/ably";
import {
  confirmOrderPaymentAtomic,
  markOrderPaymentFailedAtomic,
} from "@/lib/payment-fulfillment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/razorpay/webhook
 * Server-to-server webhook handler for asynchronous Razorpay events.
 *
 * Guarantees:
 * 1. Raw-body HMAC verification of X-Razorpay-Signature
 * 2. Durable event deduplication via WebhookEvent.eventId (x-razorpay-event-id)
 * 3. Atomic confirmation and out-of-order protection (PAID never overwritten by FAILED)
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature") || "";
    const eventId = (req.headers.get("x-razorpay-event-id") || "").trim();

    if (!process.env.RAZORPAY_WEBHOOK_SECRET?.trim()) {
      console.warn("[Razorpay Webhook] RAZORPAY_WEBHOOK_SECRET is not configured.");
      return NextResponse.json(
        { error: "Webhook secret is not configured." },
        { status: 503 }
      );
    }

    if (!verifyWebhookSignature(rawBody, signature)) {
      console.warn("[Razorpay Webhook] Invalid signature rejected.");
      return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
    }

    let event: Record<string, any> = {};
    try {
      event = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const eventType = String(event.event || "");
    const paymentEntity = event.payload?.payment?.entity;
    const orderEntity = event.payload?.order?.entity;
    const razorpayOrderId: string | undefined =
      paymentEntity?.order_id || orderEntity?.id || undefined;
    const razorpayPaymentId: string | undefined = paymentEntity?.id || undefined;

    // Durable event deduplication via x-razorpay-event-id
    if (eventId) {
      try {
        await prisma.webhookEvent.create({
          data: {
            eventId,
            eventType,
            razorpayOrderId: razorpayOrderId || null,
            razorpayPaymentId: razorpayPaymentId || null,
            status: "PROCESSING",
            payload: event,
          },
        });
      } catch (err: any) {
        if (err?.code === "P2002") {
          return NextResponse.json({ status: "duplicate_ignored", eventId });
        }
        throw err;
      }
    }

    // 1. Handle Payment Captured / Order Paid
    if (eventType === "payment.captured" || eventType === "order.paid") {
      if (!razorpayOrderId || !razorpayPaymentId) {
        return NextResponse.json({ status: "ignored", reason: "Missing order_id or payment_id" });
      }

      if (eventType === "payment.captured" && paymentEntity?.status !== "captured") {
        return NextResponse.json({ status: "ignored", reason: "Payment not in captured state" });
      }

      const order = await orderStore.getByRazorpayOrderId(razorpayOrderId);
      if (!order) {
        if (eventId) {
          await prisma.webhookEvent
            .update({ where: { eventId }, data: { status: "ORDER_NOT_FOUND" } })
            .catch(() => {});
        }
        return NextResponse.json({ status: "order_not_found" }, { status: 404 });
      }

      const result = await confirmOrderPaymentAtomic({
        orderNumber: order.id,
        razorpayOrderId,
        razorpayPaymentId,
        paymentAmountPaise:
          typeof paymentEntity?.amount === "number" ? paymentEntity.amount : undefined,
        paymentCurrency: paymentEntity?.currency || "INR",
      });

      if (!result.alreadyPaid) {
        void publishAdminOrderEvent("order.paid", { orderId: order.id, status: "CONFIRMED" });
      }

      if (eventId) {
        await prisma.webhookEvent
          .update({
            where: { eventId },
            data: { status: result.alreadyPaid ? "ALREADY_PAID" : "PROCESSED" },
          })
          .catch(() => {});
      }

      return NextResponse.json({
        status: result.alreadyPaid ? "already_processed" : "success",
        orderId: order.id,
      });
    }

    // 2. Handle Payment Failed (never overwrites an already PAID order)
    if (eventType === "payment.failed") {
      if (razorpayOrderId) {
        const order = await orderStore.getByRazorpayOrderId(razorpayOrderId);
        if (order) {
          await markOrderPaymentFailedAtomic({
            orderNumber: order.id,
            razorpayOrderId,
            razorpayPaymentId: razorpayPaymentId || null,
            failureReason: paymentEntity?.error_description || "Payment failed",
          });
        }
      }
      if (eventId) {
        await prisma.webhookEvent
          .update({ where: { eventId }, data: { status: "PROCESSED" } })
          .catch(() => {});
      }
      return NextResponse.json({ status: "recorded_payment_failure" });
    }

    if (eventId) {
      await prisma.webhookEvent
        .update({ where: { eventId }, data: { status: "IGNORED" } })
        .catch(() => {});
    }
    return NextResponse.json({ status: "ignored_event", event: eventType });
  } catch (error) {
    console.error("[Razorpay Webhook] Processing error:", error);
    return NextResponse.json({ error: "Webhook processing error" }, { status: 500 });
  }
}
