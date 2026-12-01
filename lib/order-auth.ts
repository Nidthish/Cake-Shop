import crypto from "crypto";

function getOrderSigningSecret(): string {
  const secret =
    process.env.JWT_SECRET ||
    process.env.RAZORPAY_KEY_SECRET ||
    process.env.ADMIN_JWT_SECRET ||
    "";
  return secret.trim();
}

/**
 * Generates a stateless HMAC-SHA256 access token for an orderNumber so
 * guest customers can view/reconcile/download their own order without
 * allowing enumeration of other customers' orders.
 */
export function createOrderAccessToken(orderNumber: string): string {
  const secret = getOrderSigningSecret();
  if (!secret || !orderNumber) return "";
  return crypto
    .createHmac("sha256", secret)
    .update(`order-access:${orderNumber.trim()}`)
    .digest("hex");
}

export function verifyOrderAccessToken(
  orderNumber: string,
  token?: string | null
): boolean {
  if (!orderNumber || !token) return false;
  const expected = createOrderAccessToken(orderNumber);
  if (!expected) return false;
  const a = Buffer.from(expected, "utf-8");
  const b = Buffer.from(token.trim(), "utf-8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
