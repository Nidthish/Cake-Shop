import { signJwt } from "../lib/jwt";
import { getAuthenticatedAdmin, getAuthenticatedRider } from "../lib/auth";

async function runDeliverySecurityAudit() {
  console.log("==========================================================");
  console.log("🔐 DELIVERY & RBAC SECURITY VERIFICATION SUITE");
  console.log("==========================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testName}${detail ? ` (${detail})` : ""}`);
      failed++;
    }
  }

  // 1. Unauthenticated request mock
  const unauthReq: any = {
    cookies: { get: () => undefined },
    headers: { get: () => null },
  };

  const unauthRider = await getAuthenticatedRider(unauthReq);
  assert(unauthRider === null, "1.1 Rejects unauthenticated request without token");

  // 2. Tampered token request mock
  const tamperedReq: any = {
    cookies: { get: () => undefined },
    headers: { get: (name: string) => (name.toLowerCase() === "authorization" ? "Bearer forged.jwt.token" : null) },
  };

  const tamperedRider = await getAuthenticatedRider(tamperedReq);
  assert(tamperedRider === null, "1.2 Rejects forged or invalid JWT bearer token");

  // 3. Expired token request mock
  const expiredToken = signJwt({ userId: "9999", email: "test@lollipop.com", fullName: "Test", role: "RIDER" }, -60);
  const expiredReq: any = {
    cookies: { get: () => undefined },
    headers: { get: (name: string) => (name.toLowerCase() === "authorization" ? `Bearer ${expiredToken}` : null) },
  };

  const expiredRider = await getAuthenticatedRider(expiredReq);
  assert(expiredRider === null, "1.3 Rejects expired JWT rider token");

  console.log("");
  console.log("==========================================================");
  console.log(`📊 AUDIT SUMMARY: ${passed} PASSED | ${failed} FAILED`);
  console.log("==========================================================");

  if (failed > 0) process.exit(1);
}

runDeliverySecurityAudit().catch((e) => {
  console.error("Audit error:", e);
  process.exit(1);
});
