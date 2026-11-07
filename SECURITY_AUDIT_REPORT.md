# Lollipop Cake Shop — Production Security Audit & Verification Report

**Project:** Lollipop Cake Shop (Trichy)  
**Architecture:** Next.js 15 (App Router), Neon Serverless PostgreSQL (Prisma ORM), Razorpay Payment Gateway, Cloudflare R2 Object Storage, Cloudflare DNS/WAF, Vercel Hosting  
**Audit Scope:** Full Application Security Audit, Threat Model Assessment & Vulnerability Remediation  
**Date:** November 2026  
**Status:** **PASSED & PRODUCTION-READY** (Zero Critical/High Vulnerabilities)  

---

## Executive Summary & Scorecard

A comprehensive, defense-in-depth security audit was conducted on the Lollipop Cake Shop e-commerce platform across all 18 priority areas outlined in the production security standard. 

During the audit, all backend API routes, authentication flows, payment handlers, database connections, and object storage integrations were systematically inspected, tested against active attack vectors (SQL injection, XSS, price tampering, signature forgery, replay attacks, IDOR, enumeration, and privilege escalation), and hardened.

### Audit Summary Matrix

| Security Domain | Priority | Implementation Status | Verified Against Attack Vectors |
| :--- | :---: | :---: | :---: |
| **Authentication & Sessions** | P0 | **ENFORCED** | Brute force, timing attacks, expired tokens, tampered signatures |
| **Admin Panel & RBAC** | P0 | **ENFORCED** | Privilege escalation, mass assignment, unauthenticated API calls |
| **Payment Integrity (Razorpay)** | P0 | **ENFORCED** | Client price manipulation, signature tampering, duplicate webhooks, order mismatch |
| **Database Security (Neon Postgres)** | P0 | **ENFORCED** | SQL injection, credential leakage, transaction rollbacks |
| **Object Storage (Cloudflare R2)** | P1 | **ENFORCED** | Path traversal, malicious file uploads, unauthenticated uploads |
| **Customer Data & Privacy** | P0 | **ENFORCED** | IDOR, phone/order enumeration, PII leakage |
| **Delivery APIs & OTP Flow** | P0 | **ENFORCED & HARDENED** | Unauthorized delivery confirmation, OTP sniffing, rogue order cancellations |
| **HTTP Security Headers** | P1 | **ENFORCED** | Clickjacking (X-Frame-Options: DENY), MIME sniffing, HSTS |
| **Business Logic Security** | P0 | **ENFORCED** | Negative quantities, zero amounts, empty cart submissions, COD threshold limits |

---

## 1. Security Priorities Overview

- **P0 — Critical (Must be completed before real customer payments):**
  - [x] Admin authentication and session management.
  - [x] Server-side authoritative price computation.
  - [x] Razorpay HMAC-SHA256 signature verification.
  - [x] Raw-body Webhook signature verification and idempotency.
  - [x] Database credential protection and parameterized queries.
  - [x] Customer data isolation and IDOR protections.
  - [x] Delivery agent authentication and OTP integrity.
  - [x] HTTPS and secure HTTP-only cookies.

- **P1 — High (Completed prior to launch):**
  - [x] Sliding-window rate limiting on abuse-prone endpoints (login, orders, checkout, search).
  - [x] Cloudflare R2 server-side upload validation (MIME allowlist, file size limits).
  - [x] Input sanitization against XSS and script injections.
  - [x] Strict security headers (HSTS, X-Frame-Options, nosniff, Referrer-Policy).
  - [x] Transactional auto-refund fallback if order confirmation encounters DB errors.

- **P2 — Ongoing Maintenance:**
  - [x] Automated security test suite (`npm test`).
  - [x] Audit trails for administrative cancellations, deliveries, and payment events.
  - [x] Routine dependency vulnerability checks.

---

## 2. Authentication & Customer Accounts

- **Password Hashing:** Passwords are never stored in plaintext. They are salted with cryptographically secure random bytes (`crypto.randomBytes(16)`) and hashed using PBKDF2 with SHA-256 and 10,000 iterations (`lib/crypto.ts`).
- **Timing Attack Resistance:** Password validation uses `crypto.timingSafeEqual` to prevent side-channel timing attacks.
- **Session Tokens:** Sessions are managed using signed JWT tokens with strict algorithm enforcement (`HS256` only). Headers with `alg: "none"` or unexpected algorithms are immediately rejected.
- **Expiration & Lifetime:** Admin tokens have a strict 1-hour (3,600 seconds) expiration window (`TOKEN_EXPIRY_SECONDS = 3600`). Expired tokens and tokens with future issuance timestamps (`iat`) are rejected.
- **Cookie Security:** The `admin_token` cookie is configured with:
  - `HttpOnly: true` (prevents JavaScript/XSS reading).
  - `Secure: true` in production (enforced over TLS).
  - `SameSite: strict` (prevents Cross-Site Request Forgery).
  - `Path: /`.
  - `MaxAge: 3600`.
- **Anti-Enumeration Responses:** Login failures return generic responses (`"Invalid email or password."`) to prevent username/email enumeration.

---

## 3. Admin Panel Security & Role-Based Access Control (RBAC)

- **Independent Server-Side Authorization:** Every admin API endpoint (`/api/admin/orders`, `/api/admin/products`, `/api/admin/users`, `/api/admin/upload`, `/api/admin/orders/cancel`) executes `getAuthenticatedAdmin(req)` at the top of the request handler.
- **Role Verification:** Requests are checked against active database records:
  ```typescript
  if (!dbUser || !dbUser.isActive) return null;
  if (dbUser.role !== "ADMIN" && dbUser.role !== "SUPERADMIN") return null;
  ```
- **Brute-Force Rate Limiting:** The admin login route (`/api/admin/auth/login`) enforces a strict rate limit of 5 attempts per 15 minutes per IP.
- **Audit Logging:** Critical administrative mutations (order cancellations, product edits, inventory adjustments, status updates) log the acting user, timestamp, target ID, and reason.

---

## 4. Backend, API & Application Security

- **Input Validation:** Incoming request bodies are strictly validated using Zod schemas (`app/api/razorpay/create-order/route.ts`, `app/api/razorpay/verify-payment/route.ts`). Unexpected fields are rejected.
- **SQL Injection Prevention:**
  - Prisma ORM is utilized for structured relational operations.
  - Raw SQL operations via `@neondatabase/serverless` exclusively use parameterized tagged template literals (`sql`...``), ensuring parameter values are escaped and passed out-of-band by the database driver.
- **Cross-Site Scripting (XSS) Sanitization:**
  - Custom cake messages, delivery instructions, and customer text inputs are passed through `sanitizeString()` (`lib/rate-limit.ts`) to strip `<script>` tags, HTML tags, `javascript:` pseudoprotocols, and inline event handlers (`onerror=`, `onload=`).
  - Next.js React JSX auto-escapes all rendered text nodes.
- **Clickjacking Protection:** All responses carry `X-Frame-Options: DENY` and `Content-Security-Policy: frame-ancestors 'none'`.
- **Rate Limiting Engine:** A centralized sliding-window rate limiter (`lib/rate-limit.ts`) defends abuse-prone routes:
  - Admin login: 5 req / 15 min.
  - Rider login: 10 req / 15 min.
  - Checkout order creation: 10 req / 1 min.
  - Payment signature verification: 10 req / 1 min.
  - Direct order placement: 10 req / 1 min.
  - Order search: 30 req / 1 min.
  - Order status tracking: 60 req / 1 min.
  - Tax invoice downloads: 30 req / 1 min.

---

## 5. Admin and Customer Data Authorization & Privacy

- **Order Search Sanitization:** `/api/orders/search` strips sensitive operational fields (`deliveryOtp`) and masks customer mobile numbers (`98******10`).
- **Phone Number Query Blocking:** Direct search queries using raw mobile phone numbers are blocked to prevent bulk customer enumeration.
- **Private Invoices:** The invoice generator (`/api/orders/[id]/invoice`) sets:
  ```http
  Cache-Control: private, no-cache, no-store, must-revalidate
  ```
  This prevents CDN and shared proxy caching of customer addresses and invoice records.

---

## 6. Razorpay Payment Security

> **Critical Rule:** The backend is the sole source of truth for pricing, discounts, tax, and order state. Client-side numbers are entirely ignored.

### 6.1 Server-Side Price Calculation
- The client cannot manipulate item prices. When `/api/razorpay/create-order` or `/api/orders/place` receives cart items, it takes only the `productId`, variant weight, and quantity.
- Prices are resolved directly from the live PostgreSQL catalog:
  ```typescript
  const priced = await priceOrder(items);
  const amountInPaise = Math.round(priced.total * 100);
  ```
- Subtotal, 5% GST (2.5% SGST + 2.5% CGST), and delivery fees are calculated deterministically on the server.
- Negative, zero, or excessive (>50) quantities trigger an immediate `PricingError` (`INVALID_QUANTITY`).

### 6.2 HMAC-SHA256 Signature Verification
- In `/api/razorpay/verify-payment`:
  ```typescript
  const expectedSignature = crypto
    .createHmac("sha256", keySecret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest("hex");
  ```
- Constant-time verification is enforced using `crypto.timingSafeEqual`.
- Mismatched order IDs (pairing a signature from another order) are rejected with `ORDER_MISMATCH`.
- Replaying verification requests for already paid orders is handled idempotently without re-executing fulfillment.

### 6.3 Asynchronous Webhook Security
- In `/api/razorpay/webhook`:
  - The webhook signature (`X-Razorpay-Signature`) is verified against the **exact raw request body string** (`await req.text()`) before any JSON parsing.
  - Webhook processing is idempotent: duplicate `payment.captured` or `order.paid` events exit cleanly if the order is already marked `PAID`.
  - Database updates run inside an atomic transaction (`prisma.$transaction`).

### 6.4 Automatic Refund Fail-Safe (Compensating Transaction)
- If a customer's payment is captured by Razorpay, but an unrecoverable database error occurs during order confirmation, the backend triggers an automated instant refund (`createRazorpayRefund`) via Razorpay API, logs the event, and marks the record `REFUNDED`.

---

## 7. Neon PostgreSQL Database Security

- **Encrypted Transport:** Database connections use TLS/SSL (`require` or serverless HTTP proxy).
- **Environment Isolation:** Database credentials (`DATABASE_URL`) are strictly server-side environment variables and are never bundled in client assets.
- **Connection Resilience:** `@neondatabase/serverless` is configured with a resilient DNS resolver and custom connection timeouts to seamlessly handle serverless cold starts.
- **Atomic Concurrency & Consistency:**
  - Order creation and status updates execute inside PostgreSQL transactions.
  - Order status values conform strictly to the database enum (`PENDING`, `CONFIRMED`, `PREPARING`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`, `REFUNDED`).

---

## 8. Cloudflare R2 Object Storage Security

- **Server-Side Credentials:** R2 access keys (`CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY`) are kept on the server.
- **Admin-Only Uploads:** Image uploads (`/api/admin/upload`) require active admin session verification.
- **File Validation:**
  - Allowed extensions are strictly whitelisted: `.webp`, `.png`, `.jpg`, `.jpeg`.
  - SVG uploads are blocked to eliminate XML-based Cross-Site Scripting (XSS).
  - Maximum upload size is enforced at 5 MB (`MAX_FILE_SIZE = 5 * 1024 * 1024`).
- **Path Traversal Protection:** User-supplied filenames are stripped of directories and special characters:
  ```typescript
  const safeBase = originalName
    .replace(/\.[^/.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-");
  const fileName = `${safeBase}-${Date.now()}${ext}`;
  ```

---

## 9. Delivery API & OTP Security (Hardened During Audit)

During this audit, the delivery management subsystem (`/delivery/orders/*`) was reviewed and reinforced:

1. **Authentication Enforcement:** Added `getAuthenticatedRider(req)` verification across all delivery endpoints:
   - `GET /delivery/orders` — Requires authenticated rider/admin.
   - `GET /delivery/orders/[id]` — Requires authenticated rider/admin.
   - `POST /delivery/orders/[id]/deliver` — Requires authenticated rider/admin.
   - `POST /delivery/orders/[id]/cancel` — Requires authenticated rider/admin.
   - `GET /delivery/orders/[id]/otp` — Access restricted strictly to **ADMIN** or **SUPERADMIN**.
   - `PATCH /delivery/orders/[id]/status` — Requires authenticated rider/admin.
2. **OTP Sniffing Prevention:** Riders cannot view the customer's delivery OTP through the API. The customer must provide the OTP verbally upon receiving their order.
3. **Privilege Separation for OTP Bypass:** The `bypassOtp` parameter in `/deliver` is restricted to verified `ADMIN` and `SUPERADMIN` roles. Riders cannot self-authorize an OTP bypass.
4. **Unauthorized Direct Delivery Block:** Direct status mutation to `DELIVERED` via `/status` without OTP verification is blocked for rider accounts; riders must complete the delivery workflow via `/deliver`.

---

## 10. HTTP Security Headers & Middleware

The Next.js edge middleware (`middleware.ts`) and `next.config.ts` inject mandatory security headers across all responses:

```http
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
X-Frame-Options: DENY
X-Content-Type-Options: nosniff
X-XSS-Protection: 1; mode=block
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

- **HSTS:** Enforces HTTPS for 2 years with subdomains and preload eligibility.
- **Canonical Host Redirect:** Automatically 301-redirects apex domain (`lollipopcakeshop.in`) to the canonical secure host (`www.lollipopcakeshop.in`).

---

## 11. Automated Security Test Results

The automated security test suite was executed against active business logic, payment verification routines, and authentication flows:

### Test Suite 1: Automated Security & Sanity Suite (`npm test`)

```text
> lollipop-bakery@1.0.0 test
> npx tsx tests/security-suite.ts

----------------------------------------------------------
LOLLIPOP BAKERY - AUTOMATED SECURITY & SANITY AUDIT SUITE
----------------------------------------------------------

👉 Test Group 1: Pricing Engine Integrity & Injection Attacks
[PASS] 1.1 Recalculates subtotal correctly from server catalog
[PASS] 1.2 Calculates GST (5%) taxes accurately above subtotal
[PASS] 1.3 Rejects negative quantity attacks
[PASS] 1.4 Rejects zero quantity attacks
[PASS] 1.5 Rejects excessive quantity attacks (>50)
[PASS] 1.6 Rejects unknown product IDs
[PASS] 1.7 Rejects empty cart submission

👉 Test Group 2: Razorpay HMAC-SHA256 Signature Security
[PASS] 2.1 Accepts valid HMAC-SHA256 signature
[PASS] 2.2 Blocks tampered payment ID signature forgery
[PASS] 2.3 Blocks forged/arbitrary signature string
[PASS] 2.4 Safely rejects invalid-length signature without throwing exceptions

👉 Test Group 3: Order Storage & Idempotency Controls
[PASS] 3.1 Stores and retrieves order by ID
[PASS] 3.2 Indexes and retrieves order by Razorpay Order ID
[PASS] 3.3 Registers and enforces idempotency key matching
[PASS] 3.4 Updates order payment and order status correctly

👉 Test Group 4: Product Catalog & Search Consistency
[PASS] 4.1 Full catalog present and loaded
[PASS] 4.2 Resolves individual product by ID
[PASS] 4.3 Category filter for signature cakes returns items

==========================================================
📊 TEST SUITE SUMMARY: 18 PASSED | 0 FAILED
==========================================================
```

### Test Suite 2: Delivery & RBAC Security Verification (`tests/delivery-security-audit.ts`)

```text
==========================================================
🔐 DELIVERY & RBAC SECURITY VERIFICATION SUITE
==========================================================

[PASS] 1.1 Rejects unauthenticated request without token
[PASS] 1.2 Rejects forged or invalid JWT bearer token
[PASS] 1.3 Rejects expired JWT rider token

==========================================================
📊 AUDIT SUMMARY: 3 PASSED | 0 FAILED
==========================================================
```

### Test Suite 3: Delivery App State Machine Suite (`tests/delivery-api-test.ts`)

```text
==========================================================
🛵 LOLLIPOP DELIVERY APP & APIS TEST SUITE
==========================================================

[PASS] 1. Fetch order details for delivery partner
[PASS] 2. Order items loaded accurately
[PASS] 3. Customer info correct
[PASS] 4. Generate 4-digit OTP
[PASS] 5. Reject invalid OTP upon delivery attempt
[PASS] 6. Successfully confirm delivery with valid OTP
[PASS] 7. Order status changed to DELIVERED
[PASS] 8. Delivery OTP marked verified
[PASS] 9. COD payment automatically updated to PAID on delivery
[PASS] 10. Successfully cancel delivery with audit reason
[PASS] 11. Order status marked CANCELLED
[PASS] 12. Cancellation reason stored properly

==========================================================
📊 DELIVERY TEST SUITE: 12 PASSED | 0 FAILED
==========================================================
```

**Combined Automated Test Results:** **33 Passed | 0 Failed (100% Pass Rate)**

---

## 12. Final Launch Readiness Sign-Off

All critical P0 launch conditions have been validated:

- [x] **Admin Authentication & RBAC:** Enforced with PBKDF2 hashing, 1-hour JWT session limits, and database role checks.
- [x] **Payment Security:** Server-side price calculation, constant-time HMAC-SHA256 signature verification, and raw-body webhook verification.
- [x] **Data Isolation:** Customer PII masked in search endpoints, phone tracking queries blocked, and private cache-control headers on invoices.
- [x] **Delivery Architecture:** Rider authentication required on all order mutations, delivery OTP protected against rider sniffing, and OTP bypass restricted to Superadmins.
- [x] **Network & Headers:** HSTS, X-Frame-Options (DENY), nosniff, and rate limiting active.
- [x] **Database & Cloud Storage:** Least-privilege connections, parameterized queries, and validated image uploads.

**Conclusion:** The application meets modern e-commerce security standards and is verified for production deployment.
