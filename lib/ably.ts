import { createHttpClient } from "@ably/pubsub-server";
import type { PubSubHttpClient } from "@ably/pubsub-core/api";

let cachedClient: PubSubHttpClient | null = null;
let cachedKey = "";

function getAblyApiKey(): string {
  return (process.env.ABLY_API_KEY || "").trim().replace(/^["']|["']$/g, "");
}

function getServerClient(): PubSubHttpClient | null {
  const key = getAblyApiKey();
  if (!key) return null;
  if (cachedClient && cachedKey === key) return cachedClient;
  cachedKey = key;
  cachedClient = createHttpClient({ key });
  return cachedClient;
}

export const ADMIN_ORDERS_CHANNEL = "admin-orders";

/** Creates a short-lived subscribe-only Ably TokenRequest for an authenticated admin browser session. */
export async function createAdminAblyTokenRequest(clientId: string) {
  const client = getServerClient();
  if (!client) {
    throw new Error("ABLY_API_KEY is not configured.");
  }
  return await client.auth.createTokenRequest({
    clientId,
    capability: { [ADMIN_ORDERS_CHANNEL]: ["subscribe"] },
  });
}

/** Publishes a lightweight order lifecycle event so open Admin panels refresh immediately. */
export async function publishAdminOrderEvent(
  event: "order.created" | "order.paid" | "order.cancelled",
  data: { orderId: string; status?: string }
): Promise<void> {
  const client = getServerClient();
  if (!client) return;
  try {
    await client.channels.get(ADMIN_ORDERS_CHANNEL).publish(event, {
      ...data,
      ts: Date.now(),
    });
  } catch (err) {
    console.warn("[Ably] Failed to publish admin order event:", err);
  }
}
