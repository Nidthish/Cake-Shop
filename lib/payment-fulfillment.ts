import { prisma } from "@/lib/prisma";
import { orderStore } from "@/lib/orders";
import { sendOrderConfirmationEmail } from "@/lib/email";

export interface ConfirmPaymentParams {
  orderNumber: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string;
  paymentAmountPaise?: number;
  paymentCurrency?: string;
}

export interface ConfirmPaymentResult {
  alreadyPaid: boolean;
  confirmed: boolean;
  emailSent: boolean;
}

/**
 * Atomically marks an order CONFIRMED and its payment PAID inside a Prisma transaction.
 * Validates amount/currency if provided, prevents duplicate confirmation, and guarantees
 * the confirmation email is triggered at most once via confirmationEmailSentAt.
 */
export async function confirmOrderPaymentAtomic(
  params: ConfirmPaymentParams
): Promise<ConfirmPaymentResult> {
  const {
    orderNumber,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    paymentAmountPaise,
    paymentCurrency,
  } = params;

  const txResult = await prisma.$transaction(
    async (tx) => {
      const dbOrder = await tx.order.findUnique({
        where: { orderNumber },
        include: { payment: true },
      });

      if (!dbOrder) {
        throw new Error(`Order ${orderNumber} not found in database.`);
      }

      if (
        dbOrder.payment?.razorpayOrderId &&
        dbOrder.payment.razorpayOrderId !== razorpayOrderId
      ) {
        throw new Error("Razorpay order ID mismatch.");
      }

      const expectedPaise = Math.round(Number(dbOrder.totalAmount) * 100);
      if (
        paymentAmountPaise !== undefined &&
        Math.abs(paymentAmountPaise - expectedPaise) > 1
      ) {
        throw new Error(
          `Payment amount mismatch: expected ${expectedPaise} paise, got ${paymentAmountPaise} paise.`
        );
      }

      if (
        paymentCurrency !== undefined &&
        paymentCurrency.toUpperCase() !== (dbOrder.payment?.currency || "INR").toUpperCase()
      ) {
        throw new Error(
          `Payment currency mismatch: expected ${dbOrder.payment?.currency || "INR"}, got ${paymentCurrency}.`
        );
      }

      const wasAlreadyPaid = dbOrder.payment?.paymentStatus === "PAID";

      if (!wasAlreadyPaid) {
        if (dbOrder.status === "PENDING") {
          await tx.order.update({
            where: { id: dbOrder.id },
            data: { status: "CONFIRMED" },
          });
        }

        await tx.payment.updateMany({
          where: {
            orderId: dbOrder.id,
            paymentStatus: { not: "PAID" },
          },
          data: {
            paymentStatus: "PAID",
            razorpayOrderId,
            razorpayPaymentId,
            ...(razorpaySignature ? { razorpaySignature } : {}),
            failureReason: null,
            paidAt: new Date(),
          },
        });
      }

      // Atomically claim the right to send confirmation email exactly once
      const emailClaim = await tx.order.updateMany({
        where: {
          id: dbOrder.id,
          confirmationEmailSentAt: null,
        },
        data: {
          confirmationEmailSentAt: new Date(),
        },
      });

      return {
        alreadyPaid: wasAlreadyPaid,
        shouldSendEmail: emailClaim.count === 1,
      };
    },
    { timeout: 10000 }
  );

  const updated = await orderStore.update(orderNumber, {
    paymentStatus: "PAID",
    orderStatus: "CONFIRMED",
    razorpayPaymentId,
  });

  let emailSent = false;
  if (txResult.shouldSendEmail && updated) {
    try {
      await Promise.race([
        sendOrderConfirmationEmail(updated),
        new Promise((resolve) => setTimeout(resolve, 3500)),
      ]);
      emailSent = true;
    } catch (err) {
      console.error("[confirmOrderPaymentAtomic] Email error:", err);
    }
  }

  return {
    alreadyPaid: txResult.alreadyPaid,
    confirmed: true,
    emailSent,
  };
}

/**
 * Atomically marks a payment as PAYMENT_FAILED only if it has NOT already been
 * marked PAID (prevents out-of-order payment.failed events from overwriting PAID).
 * Keeps order.status as PENDING so the customer can safely retry.
 */
export async function markOrderPaymentFailedAtomic(params: {
  orderNumber: string;
  razorpayOrderId: string;
  razorpayPaymentId?: string | null;
  failureReason?: string | null;
}): Promise<boolean> {
  const updatedCount = await prisma.$transaction(async (tx) => {
    const dbOrder = await tx.order.findUnique({
      where: { orderNumber: params.orderNumber },
      include: { payment: true },
    });
    if (!dbOrder || !dbOrder.payment) return 0;
    if (dbOrder.payment.paymentStatus === "PAID") return 0;

    const res = await tx.payment.updateMany({
      where: {
        orderId: dbOrder.id,
        paymentStatus: { not: "PAID" },
      },
      data: {
        paymentStatus: "PAYMENT_FAILED",
        ...(params.razorpayPaymentId ? { razorpayPaymentId: params.razorpayPaymentId } : {}),
        failureReason: params.failureReason || "Payment failed",
      },
    });
    return res.count;
  });

  if (updatedCount > 0) {
    await orderStore.update(params.orderNumber, {
      paymentStatus: "PAYMENT_FAILED",
      ...(params.razorpayPaymentId ? { razorpayPaymentId: params.razorpayPaymentId } : {}),
    });
  }

  return updatedCount > 0;
}
