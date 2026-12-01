import Razorpay from "razorpay";
import crypto from "crypto";

/**
 * Server-only Razorpay client. RAZORPAY_KEY_SECRET must never be exposed to
 * the browser — this file is only ever imported from Route Handlers
 * (app/api/**) which run exclusively on the server.
 */
function getEnv(name: string): string {
  const value = process.env[name];
  if (!value) return "";
  return value.trim().replace(/^["']|["']$/g, "");
}

let cachedClient: Razorpay | null = null;
let cachedKeyId = "";
let cachedKeySecret = "";

export function isRazorpayConfigured(): boolean {
  const keyId = getEnv("RAZORPAY_KEY_ID");
  const keySecret = getEnv("RAZORPAY_KEY_SECRET");
  if (!keyId || !keySecret) return false;
  if (
    keyId.includes("xxxxxxxx") ||
    keyId.startsWith("rzp_test_xxxx") ||
    keySecret.includes("your_razorpay") ||
    keySecret.includes("here")
  ) {
    return false;
  }
  return true;
}

/** Safe diagnostic summary for server logs — never exposes RAZORPAY_KEY_SECRET. */
export function getRazorpayDiagnostics() {
  const keyId = getEnv("RAZORPAY_KEY_ID");
  const keySecret = getEnv("RAZORPAY_KEY_SECRET");
  const publicKeyId = getEnv("NEXT_PUBLIC_RAZORPAY_KEY_ID");
  return {
    configured: isRazorpayConfigured(),
    mode: keyId.startsWith("rzp_live_") ? "live" : keyId.startsWith("rzp_test_") ? "test" : "unknown",
    keyIdPrefix: keyId ? `${keyId.slice(0, 12)}...` : "missing",
    publicKeyMatches: !publicKeyId || publicKeyId === keyId,
    hasKeySecret: Boolean(keySecret),
    keySecretLength: keySecret.length,
  };
}

export function getRazorpayClient(): Razorpay {
  const keyId = getEnv("RAZORPAY_KEY_ID");
  const keySecret = getEnv("RAZORPAY_KEY_SECRET");
  if (!keyId || !keySecret) {
    throw new Error(
      `Razorpay environment variables "RAZORPAY_KEY_ID" or "RAZORPAY_KEY_SECRET" are missing or not set in .env`
    );
  }
  if (cachedClient && cachedKeyId === keyId && cachedKeySecret === keySecret) {
    return cachedClient;
  }
  cachedKeyId = keyId;
  cachedKeySecret = keySecret;
  cachedClient = new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
  return cachedClient;
}

export function getRazorpayPublicKeyId(): string {
  return getEnv("RAZORPAY_KEY_ID");
}

/**
 * Verifies the HMAC-SHA256 signature Razorpay returns after checkout, using
 * the official recipe: HMAC_SHA256(order_id + "|" + payment_id, key_secret)
 * must equal the signature returned to the browser. This MUST be done
 * server-side — trusting a client-reported "payment succeeded" flag is a
 * critical security hole and is exactly what this function prevents.
 */
export function verifyPaymentSignature(params: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): boolean {
  const secret = getEnv("RAZORPAY_KEY_SECRET");
  if (
    !secret ||
    !params.razorpay_order_id ||
    !params.razorpay_payment_id ||
    !params.razorpay_signature
  ) {
    return false;
  }
  const body = `${params.razorpay_order_id}|${params.razorpay_payment_id}`;
  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(body)
    .digest("hex");

  // Constant-time comparison to avoid timing attacks.
  const a = Buffer.from(expectedSignature, "utf-8");
  const b = Buffer.from(params.razorpay_signature, "utf-8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies an incoming Razorpay webhook signature (X-Razorpay-Signature
 * header) against RAZORPAY_WEBHOOK_SECRET. Optional but recommended for
 * production so payment confirmation doesn't depend solely on the client
 * redirect completing.
 */
export function verifyWebhookSignature(rawBody: string, signature: string): boolean {
  const secret = getEnv("RAZORPAY_WEBHOOK_SECRET");
  if (!secret || !signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "utf-8");
  const b = Buffer.from(signature, "utf-8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface RazorpayRefundResult {
  id: string;
  entity: "refund";
  amount: number;
  base_amount?: number;
  currency: string;
  payment_id: string;
  status: "pending" | "processed" | "failed" | string;
  speed_requested?: "normal" | "optimum" | string;
  speed_processed?: "instant" | "normal" | string;
  receipt?: string | null;
  acquirer_data?: { arn?: string | null; rrn?: string | null; utr?: string | null };
  notes?: Record<string, string>;
  created_at?: number;
}

/** Sanitizes an idempotency key to [A-Za-z0-9_-] with min length 10 per Razorpay docs. */
function normalizeRefundIdempotencyKey(raw?: string): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 64);
  return cleaned.length >= 10 ? cleaned : undefined;
}

/**
 * Initiates a Razorpay refund via POST /v1/payments/:id/refund.
 * Supports both Normal ("normal") and Instant ("optimum") refunds,
 * optional X-Refund-Idempotency header, and automatic fallback to "normal"
 * if Razorpay reports instant refund is unsupported for the payment method.
 */
export async function createRazorpayRefund(
  paymentId: string,
  options?: {
    amountInRupees?: number;
    notes?: Record<string, string>;
    speed?: "normal" | "optimum";
    receipt?: string;
    idempotencyKey?: string;
  }
): Promise<RazorpayRefundResult> {
  const cleanPaymentId = (paymentId || "").trim();
  if (!cleanPaymentId) {
    throw new Error("A valid Razorpay payment ID is required to issue a refund.");
  }

  const keyId = getEnv("RAZORPAY_KEY_ID");
  const keySecret = getEnv("RAZORPAY_KEY_SECRET");
  if (!keyId || !keySecret) {
    throw new Error(
      `Razorpay environment variables "RAZORPAY_KEY_ID" or "RAZORPAY_KEY_SECRET" are missing or not set in .env`
    );
  }

  const requestedSpeed: "normal" | "optimum" = options?.speed ?? "normal";
  const payload: {
    amount?: number;
    speed: "normal" | "optimum";
    notes?: Record<string, string>;
    receipt?: string;
  } = {
    speed: requestedSpeed,
  };

  if (options?.amountInRupees !== undefined) {
    const amountInPaise = Math.round(options.amountInRupees * 100);
    if (!Number.isFinite(amountInPaise) || amountInPaise < 100) {
      throw new Error("Refund amount must be at least ₹1 (100 paise).");
    }
    payload.amount = amountInPaise;
  }
  if (options?.notes) {
    payload.notes = options.notes;
  }
  if (options?.receipt) {
    payload.receipt = options.receipt.trim().slice(0, 40);
  }

  const sendRefundRequest = async (
    bodyPayload: typeof payload,
    idemKey?: string
  ): Promise<RazorpayRefundResult> => {
    const headers: Record<string, string> = {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
      "Content-Type": "application/json",
    };
    if (idemKey) {
      headers["X-Refund-Idempotency"] = idemKey;
    }

    const res = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(cleanPaymentId)}/refund`,
      {
        method: "POST",
        headers,
        body: JSON.stringify(bodyPayload),
      }
    );

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const description =
        data?.error?.description || data?.message || `Razorpay refund failed (${res.status})`;
      const err = new Error(description) as Error & {
        statusCode?: number;
        error?: { code?: string; description?: string };
      };
      err.statusCode = res.status;
      err.error = data?.error || { description };
      throw err;
    }

    return data as RazorpayRefundResult;
  };

  const idempotencyKey = normalizeRefundIdempotencyKey(options?.idempotencyKey);

  try {
    return await sendRefundRequest(payload, idempotencyKey);
  } catch (err: unknown) {
    const rzpErr = err as { error?: { description?: string }; message?: string };
    const desc = (rzpErr?.error?.description || rzpErr?.message || "").toLowerCase();
    // Per Razorpay Instant Refund docs: if instant refund is not supported for this
    // payment method/acquirer, automatically fall back to a normal refund.
    if (requestedSpeed === "optimum" && desc.includes("instant refund not supported")) {
      const fallbackKey = idempotencyKey ? `${idempotencyKey}-normal`.slice(0, 64) : undefined;
      return await sendRefundRequest({ ...payload, speed: "normal" }, fallbackKey);
    }
    throw err;
  }
}

export interface RazorpayPaymentEntity {
  id: string;
  entity: "payment";
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed" | string;
  order_id: string | null;
  method?: string;
  captured?: boolean;
  error_code?: string | null;
  error_description?: string | null;
  created_at?: number;
}

/** Fetches a single payment from Razorpay API to verify capture, amount, and currency. */
export async function fetchRazorpayPayment(paymentId: string): Promise<RazorpayPaymentEntity> {
  const client = getRazorpayClient();
  const paymentsApi = client.payments as unknown as {
    fetch: (id: string) => Promise<RazorpayPaymentEntity>;
  };
  return await paymentsApi.fetch(paymentId.trim());
}

/** Fetches all payment attempts for a Razorpay order ID (used for reconciliation). */
export async function fetchRazorpayOrderPayments(
  razorpayOrderId: string
): Promise<RazorpayPaymentEntity[]> {
  const client = getRazorpayClient();
  const ordersApi = client.orders as unknown as {
    fetchPayments: (id: string) => Promise<{ items?: RazorpayPaymentEntity[] }>;
  };
  const res = await ordersApi.fetchPayments(razorpayOrderId.trim());
  return Array.isArray(res?.items) ? res.items : [];
}

/** Captures an authorized-but-uncaptured Razorpay payment. */
export async function captureRazorpayPayment(
  paymentId: string,
  amountInPaise: number,
  currency = "INR"
): Promise<RazorpayPaymentEntity> {
  const client = getRazorpayClient();
  const paymentsApi = client.payments as unknown as {
    capture: (id: string, amount: number, currency: string) => Promise<RazorpayPaymentEntity>;
  };
  return await paymentsApi.capture(paymentId.trim(), amountInPaise, currency);
}
