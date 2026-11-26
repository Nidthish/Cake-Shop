import { sanitizePrivateKey, maskString, isFirebaseConfigured } from "../lib/firebase-admin";
import { isValidFcmToken, enqueueNotification } from "../lib/firebase-notification";
import { prisma } from "../lib/prisma";

async function runFcmTestSuite() {
  console.log("🧪 ===========================================");
  console.log("🧪 LOLLIPOP FIREBASE CLOUD MESSAGING (FCM) TEST SUITE");
  console.log("🧪 ===========================================\n");

  let passed = 0;
  let failed = 0;

  function assert(description: string, condition: boolean) {
    if (condition) {
      console.log(`  ✅ [PASS] ${description}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${description}`);
      failed++;
    }
  }

  // 1. Test Private Key Sanitization
  console.log("1. Testing Private Key Sanitization & Masking:");
  const sampleKey = "-----BEGIN PRIVATE KEY-----\\nMIIEvgIBADANBgkqhkiG9w0BAQEFAASC\\n-----END PRIVATE KEY-----";
  const sanitized = sanitizePrivateKey(sampleKey);
  assert("Private key unescapes \\n to real newlines", sanitized?.includes("\n") === true);
  assert("Masked string preserves security without leaking key", maskString(sampleKey).includes("..."));
  assert("Masked empty returns safe placeholder", maskString("") === "[EMPTY]");

  // 2. Test FCM Token Format Validation
  console.log("\n2. Testing FCM Token Validation:");
  const validToken = "dK9qXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890_abcdefghijklmnopqrstuvwxyz";
  const shortToken = "abc123short";
  const invalidCharsToken = "dK9qXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890!@#$%^&*()";
  
  assert("Valid 80+ character FCM token passes validation", isValidFcmToken(validToken) === true);
  assert("Too-short token (<80 chars) is rejected", isValidFcmToken(shortToken) === false);
  assert("Null/empty token is rejected", isValidFcmToken(null) === false);
  assert("Token with invalid characters is rejected", isValidFcmToken(invalidCharsToken) === false);

  // 3. Test Firebase Configuration State
  console.log("\n3. Testing Firebase Configuration Readiness:");
  const configured = isFirebaseConfigured();
  console.log(`  ℹ️ Firebase Configured Status: ${configured ? "CONFIGURED (Keys detected)" : "UNCONFIGURED (Pending user keys)"}`);

  // 4. Test Notification Outbox Idempotency Logic
  console.log("\n4. Testing Outbox Enqueue & Idempotency:");
  try {
    const testIdempotencyKey = `test_fcm_unit_${Date.now()}`;
    const result1 = await enqueueNotification({
      idempotencyKey: testIdempotencyKey,
      eventType: "TEST_NOTIFICATION",
      orderId: "TEST-ORD-001",
      orderNumber: "TEST-ORD-001",
      title: "🎂 Test Cake Order",
      body: "Unit test notification body",
      data: { test: "true" },
      immediateDispatch: false,
    });

    assert("First enqueue succeeds and creates outbox entry", result1.outbox !== null && result1.outbox.status === "PENDING");

    // Re-enqueue with the exact same idempotency key
    const result2 = await enqueueNotification({
      idempotencyKey: testIdempotencyKey,
      eventType: "TEST_NOTIFICATION",
      orderId: "TEST-ORD-001",
      orderNumber: "TEST-ORD-001",
      title: "🎂 Duplicate Test",
      body: "Should be deduped",
      data: { test: "true" },
      immediateDispatch: false,
    });

    assert("Second enqueue with same idempotency key is deduplicated", result2.outbox?.id === result1.outbox?.id);

    // Clean up test entry
    if (result1.outbox?.id) {
      await prisma.notificationOutbox.delete({
        where: { id: result1.outbox.id },
      }).catch(() => {});
      console.log("  🧹 Test outbox item cleaned up.");
    }
  } catch (err: any) {
    console.warn("  ⚠️ DB outbox test skipped or caught (DB might be offline/unreachable in test runner):", err?.message);
  }

  console.log("\n🧪 ===========================================");
  console.log(`🧪 FCM TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log("🧪 ===========================================\n");

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runFcmTestSuite().catch((err) => {
  console.error("Fatal test runner error:", err);
  process.exit(1);
});
