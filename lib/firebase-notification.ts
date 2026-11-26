import { ensureFirebaseInitialized, getFirebaseMessaging, resolveFirebaseCredentials } from "./firebase-admin";
import { prisma } from "./prisma";

// 1. Strict validation of FCM tokens (rejects dummies & malformed strings)
export function isValidFcmToken(token: unknown): boolean {
  if (!token || typeof token !== "string") return false;
  const trimmed = token.trim();
  if (trimmed.length < 80 || trimmed.length > 500) return false;
  return /^[a-zA-Z0-9_\-:]+$/.test(trimmed);
}

// 2. Query active registered devices for Admin, Staff, & Riders
export async function getActiveStoreDeviceTokens(): Promise<string[]> {
  try {
    const records = await prisma.adminDeviceToken.findMany({
      where: {
        isActive: true,
        admin: {
          isActive: true,
          role: { in: ["ADMIN", "SUPERADMIN", "STAFF", "RIDER"] },
        },
      },
      select: { token: true },
    });
    return Array.from(new Set(records.map((r) => r.token).filter(isValidFcmToken)));
  } catch (err) {
    console.error("❌ [FCM] Failed to query active store device tokens:", err);
    return [];
  }
}

// 2b. Query active tokens for a specific rider or admin
export async function getActiveUserDeviceTokens(userId: string | bigint): Promise<string[]> {
  try {
    const userIdBigInt = typeof userId === "bigint" ? userId : BigInt(userId);
    const records = await prisma.adminDeviceToken.findMany({
      where: {
        adminId: userIdBigInt,
        isActive: true,
        admin: {
          isActive: true,
        },
      },
      select: { token: true },
    });
    return Array.from(new Set(records.map((r) => r.token).filter(isValidFcmToken)));
  } catch (err) {
    console.error(`❌ [FCM] Failed to query device tokens for user ${userId}:`, err);
    return [];
  }
}

// 3. High-level Trigger: New Order Received
export async function sendNewOrderNotification(order: {
  id: string | bigint;
  orderNumber?: string;
  customerName?: string;
  totalAmount: number | string;
}) {
  const orderNum = String(order.orderNumber || order.id);
  const formattedAmount = Number(order.totalAmount).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  });
  const customerName = (order.customerName || "Customer").trim();
  const title = "🎂 New Order Received!";
  const body = `${customerName} placed order #${orderNum} worth ₹${formattedAmount}.`;

  const payloadData: Record<string, string> = {
    type: "new_order",
    orderId: String(order.id),
    orderNumber: orderNum,
    amount: String(order.totalAmount),
    click_action: "FLUTTER_NOTIFICATION_CLICK",
  };

  return await enqueueNotification({
    idempotencyKey: `new_order_${orderNum}`,
    eventType: "NEW_ORDER",
    orderId: String(order.id),
    orderNumber: orderNum,
    title,
    body,
    data: payloadData,
    immediateDispatch: true,
  });
}

// 4. High-level Trigger: Courier / Rider Assignment
export async function sendOrderAssignedToRiderNotification(assignment: {
  riderId: string | bigint;
  orderId: string | bigint;
  orderNumber?: string;
  customerName?: string;
  deliveryTimeWindow?: string;
}) {
  const orderNum = String(assignment.orderNumber || assignment.orderId);
  const timeSlot = assignment.deliveryTimeWindow || "Today";
  const title = "🛵 Order Assigned for Delivery";
  const body = `Order #${orderNum} assigned to you. Slot: ${timeSlot}.`;

  const payloadData: Record<string, string> = {
    type: "order_assigned",
    orderId: String(assignment.orderId),
    orderNumber: orderNum,
    riderId: String(assignment.riderId),
    click_action: "FLUTTER_NOTIFICATION_CLICK",
  };

  return await enqueueNotification({
    idempotencyKey: `order_assigned_${orderNum}_${assignment.riderId}`,
    eventType: "ORDER_STATUS",
    orderId: String(assignment.orderId),
    orderNumber: orderNum,
    title,
    body,
    data: payloadData,
    immediateDispatch: true,
    targetUserId: assignment.riderId,
  });
}

// 5. High-level Trigger: Order Status Change
export async function sendOrderStatusNotification(update: {
  orderId: string | bigint;
  orderNumber?: string;
  newStatus: string;
  reason?: string;
}) {
  const orderNum = String(update.orderNumber || update.orderId);
  const title = `📦 Order #${orderNum} Status Updated`;
  const body = update.reason
    ? `Status changed to ${update.newStatus}: ${update.reason}`
    : `Status changed to ${update.newStatus}.`;

  const payloadData: Record<string, string> = {
    type: "order_status",
    orderId: String(update.orderId),
    orderNumber: orderNum,
    status: update.newStatus,
    click_action: "FLUTTER_NOTIFICATION_CLICK",
  };

  return await enqueueNotification({
    idempotencyKey: `order_status_${orderNum}_${update.newStatus}_${Date.now()}`,
    eventType: "ORDER_STATUS",
    orderId: String(update.orderId),
    orderNumber: orderNum,
    title,
    body,
    data: payloadData,
    immediateDispatch: true,
  });
}

// 6. Enqueue with Idempotency & Bounded Immediate Dispatch
export async function enqueueNotification(options: {
  idempotencyKey: string;
  eventType: string;
  orderId?: string;
  orderNumber?: string;
  title: string;
  body: string;
  data?: Record<string, string>;
  immediateDispatch?: boolean;
  targetUserId?: string | bigint;
}) {
  try {
    const existing = await prisma.notificationOutbox.findUnique({
      where: { idempotencyKey: options.idempotencyKey },
    });

    if (existing) {
      if (existing.status === "SENT") return { outbox: existing, dispatched: false };
      if (options.immediateDispatch) {
        const dispatched = await dispatchOutboxNotification(existing.id, options.targetUserId);
        return { outbox: existing, dispatched };
      }
      return { outbox: existing, dispatched: false };
    }

    const outbox = await prisma.notificationOutbox.create({
      data: {
        idempotencyKey: options.idempotencyKey,
        eventType: options.eventType,
        orderId: options.orderId ? String(options.orderId) : null,
        orderNumber: options.orderNumber ? String(options.orderNumber) : null,
        title: options.title,
        body: options.body,
        data: options.data || {},
        status: "PENDING",
        attempts: 0,
        maxAttempts: 3,
      },
    });

    if (options.immediateDispatch) {
      const dispatched = await dispatchOutboxNotification(outbox.id, options.targetUserId);
      // Opportunistically retry any older pending/failed outbox items in the background
      // so retries happen promptly even when Vercel Hobby limits cron jobs to once per day.
      triggerOutboxSweepIfDue();
      return { outbox, dispatched };
    }

    triggerOutboxSweepIfDue();
    return { outbox, dispatched: false };
  } catch (err: any) {
    console.error("❌ [FCM Outbox Enqueue Error]:", err?.message || err);
    return { outbox: null, dispatched: false, error: err?.message };
  }
}

// 7. Multicast Dispatch with Automatic Dead-Token Cleanup
export async function dispatchOutboxNotification(
  outboxId: string,
  targetUserId?: string | bigint
): Promise<boolean> {
  const item = await prisma.notificationOutbox.findUnique({ where: { id: outboxId } });
  if (!item || item.status === "SENT") return true;

  await prisma.notificationOutbox.update({
    where: { id: outboxId },
    data: { status: "PROCESSING", attempts: { increment: 1 } },
  });

  // Check if Firebase credentials exist
  const creds = await resolveFirebaseCredentials();
  if (!creds) {
    console.warn("⚠️ [FCM Dispatch] Skipped: Firebase credentials not configured yet.");
    await prisma.notificationOutbox.update({
      where: { id: outboxId },
      data: {
        status: "FAILED",
        lastError: "FIREBASE_CREDENTIALS_NOT_CONFIGURED",
        nextRetryAt: new Date(Date.now() + 60 * 1000), // Retry in 1 min
      },
    });
    return false;
  }

  // Get recipient tokens
  const tokens = targetUserId
    ? await getActiveUserDeviceTokens(targetUserId)
    : await getActiveStoreDeviceTokens();

  if (tokens.length === 0) {
    console.log(`ℹ️ [FCM Dispatch] No active devices registered for outbox item ${outboxId}.`);
    await prisma.notificationOutbox.update({
      where: { id: outboxId },
      data: { status: "SENT", sentAt: new Date(), lastError: "NO_ACTIVE_DEVICES" },
    });
    return true;
  }

  try {
    await ensureFirebaseInitialized();
    const messaging = getFirebaseMessaging();

    const response = await messaging.sendEachForMulticast({
      tokens,
      notification: { title: item.title, body: item.body },
      data: (item.data as Record<string, string>) || {},
      android: {
        priority: "high",
        notification: {
          sound: "default",
          channelId: "admin_orders_channel",
          clickAction: "FLUTTER_NOTIFICATION_CLICK",
        },
      },
    });

    // Purge expired tokens automatically
    const invalidTokens: string[] = [];
    response.responses.forEach((res, idx) => {
      if (!res.success) {
        const code = res.error?.code;
        if (
          code === "messaging/invalid-registration-token" ||
          code === "messaging/registration-token-not-registered"
        ) {
          invalidTokens.push(tokens[idx]);
        }
      }
    });

    if (invalidTokens.length > 0) {
      console.log(`🧹 [FCM Dispatch] Deactivating ${invalidTokens.length} expired FCM tokens.`);
      await prisma.adminDeviceToken.updateMany({
        where: { token: { in: invalidTokens } },
        data: { isActive: false },
      });
    }

    const isSuccess = response.successCount > 0;
    await prisma.notificationOutbox.update({
      where: { id: outboxId },
      data: {
        status: isSuccess ? "SENT" : "FAILED",
        sentAt: isSuccess ? new Date() : null,
        lastError:
          response.failureCount > 0
            ? `${response.failureCount}/${tokens.length} failed: ${response.responses.find((r) => !r.success)?.error?.message || "Unknown error"}`
            : null,
      },
    });

    return isSuccess;
  } catch (err: any) {
    console.error(`❌ [FCM Dispatch Error for ${outboxId}]:`, err?.message || err);
    await prisma.notificationOutbox.update({
      where: { id: outboxId },
      data: {
        status: "FAILED",
        lastError: err?.message || "DISPATCH_EXCEPTION",
        nextRetryAt: new Date(Date.now() + 60 * 1000),
      },
    });
    return false;
  }
}

let lastOutboxSweepAt = 0;
const OUTBOX_SWEEP_COOLDOWN_MS = 60 * 1000;

/**
 * Opportunistically triggers a non-blocking outbox retry sweep at most once per minute.
 * Keeps failed notification retries responsive on Vercel Hobby (which limits crons to daily).
 */
function triggerOutboxSweepIfDue() {
  const now = Date.now();
  if (now - lastOutboxSweepAt < OUTBOX_SWEEP_COOLDOWN_MS) return;
  lastOutboxSweepAt = now;
  processNotificationOutbox(10).catch((err) => {
    console.warn("⚠️ [FCM Outbox Opportunistic Sweep]:", err?.message || err);
  });
}

// 8. Batch process pending notifications from the outbox (Used by cron job)
export async function processNotificationOutbox(limit = 25): Promise<{
  processed: number;
  successes: number;
  failures: number;
}> {
  const pending = await prisma.notificationOutbox.findMany({
    where: {
      status: { in: ["PENDING", "FAILED"] },
      attempts: { lt: 3 },
      OR: [
        { nextRetryAt: null },
        { nextRetryAt: { lte: new Date() } },
      ],
    },
    take: limit,
    orderBy: { createdAt: "asc" },
  });

  let successes = 0;
  let failures = 0;

  for (const item of pending) {
    const success = await dispatchOutboxNotification(item.id);
    if (success) {
      successes++;
    } else {
      failures++;
    }
  }

  return { processed: pending.length, successes, failures };
}
