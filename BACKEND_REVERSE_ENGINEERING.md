# Backend Reverse-Engineering & Technical Architecture Report

## 1. Executive Summary

This document provides a comprehensive reverse-engineering report of the observable backend capabilities, architecture, and business logic for an enterprise cake-commerce system. 

Per the master specification, this analysis adheres to the following foundational principles:
1. **Behavioral Specification**: The reference system is evaluated exclusively on its publicly observable inputs, outputs, validation invariants, network exchanges, state transitions, and database structures.
2. **Zero Creative Asset Copying**: All user interfaces, visual design, typography, brand names, product creative assets, and logos are strictly excluded. The new implementation features an original identity ("Artisan Confections Engine") with completely independent frontend architecture and clean code.
3. **No Lollipop Material**: All reference to any "lollipop" branded legacy or collateral is completely excluded. The architecture is synthesized into a pristine, modular, modern e-commerce backend platform built on **Next.js App Router**, **TypeScript**, **PostgreSQL**, and **Prisma ORM**.
4. **Strict Evidence Classification**: Every discovered behavior is categorized under an explicit evidence level (`CONFIRMED`, `INFERRED`, `UNKNOWN`, `NOT_IMPLEMENTED`). No assumptions are treated as facts.

---

## 2. Reverse-Engineering Evidence Level Matrix

Every subsystem and functional behavior has been analyzed and classified under strict evidence thresholds:

| Functional Subsystem | Specific Capability | Evidence Level | Confidence | Observable Source / Validation Basis |
| :--- | :--- | :--- | :--- | :--- |
| **Catalog** | Hierarchical Category & Subcategory structure | **CONFIRMED** | High | Public catalog listing, URL slug convention, admin schema |
| **Catalog** | Multi-weight Product Variants (0.5kg, 1kg, 1.5kg, etc.) | **CONFIRMED** | High | Observed in product detail views, variant tables, pricing engine |
| **Catalog** | Dietary Classification (Eggless vs With Egg) | **CONFIRMED** | High | Observed in catalog filters, variant flags, cart parameters |
| **Catalog** | In-Memory Lazy 60-Second TTL Cache | **CONFIRMED** | High | Documented performance architecture; dynamic revalidation |
| **Catalog** | Pausing / Resuming Sales (`isActive` flag) | **CONFIRMED** | High | Admin API (`PUT /api/admin/products/[id]`), DB `is_active` |
| **Pricing** | Server-Side Authoritative Recomputation | **CONFIRMED** | High | Client prices completely discarded in Route Handler |
| **Pricing** | SGST (2.5%) & CGST (2.5%) Tax Split (5% GST) | **CONFIRMED** | High | `SGST_RATE = 0.025`, `CGST_RATE = 0.025` in pricing service |
| **Pricing** | Handcrafted Free Delivery (`DELIVERY_FEE = 0`) | **CONFIRMED** | High | Hardcoded zero-fee logic with promotional delivery threshold |
| **Pricing** | Minimum Order Subtotal Threshold (₹300) | **CONFIRMED** | High | Server validation rejects checkout below ₹300 subtotal |
| **Pricing** | Cash on Delivery (COD) Minimum Threshold (₹1,000) | **CONFIRMED** | High | Route handler enforces `COD_MIN_SUBTOTAL = 1000` |
| **Promotions** | "Buy 1kg Get 1/2kg Free" Offer Pairing | **CONFIRMED** | High | Variant offer mapping; restricted strictly to With Egg items |
| **Cart** | Client-Side Transient Cart with Local Persistence | **CONFIRMED** | High | Client session persistence; validated upon checkout dispatch |
| **Cart** | Server-Side Cart Synchronization / Merging | **NOT_IMPLEMENTED** | High | No persistent server-side cart entity observed in guest flow |
| **Checkout** | Indian Phone & 6-Digit Pincode Validation | **CONFIRMED** | High | Zod schema: `/^[6-9]\d{9}$/` for mobile, `/^\d{6}$/` for pincode |
| **Checkout** | Delivery Date & Slot Scheduling | **CONFIRMED** | High | Mandatory `schedule.date` & `schedule.timeSlot` fields |
| **Checkout** | Custom Cake Message & Special Instructions | **CONFIRMED** | High | Sanitized string inputs attached to line items and orders |
| **Checkout** | Idempotency Key Handling | **CONFIRMED** | High | Checks cached idempotency key to prevent double charging |
| **Payments** | Razorpay Order Creation via Server SDK | **CONFIRMED** | High | Server-side Razorpay client instantiated with Key & Secret |
| **Payments** | HMAC-SHA256 Constant-Time Signature Verification | **CONFIRMED** | High | `crypto.timingSafeEqual` over SHA256(order_id \| payment_id) |
| **Payments** | Order ID Cryptographic Tamper Protection | **CONFIRMED** | High | Server verifies `order.razorpayOrderId === razorpay_order_id` |
| **Payments** | Server-Side Automated Razorpay Refund on Cancel | **CONFIRMED** | High | Admin cancel invokes Razorpay Refund API with order notes |
| **Payments** | Server Webhook (`POST /api/razorpay/webhook`) | **INFERRED** | Medium | Signature verification utility exists; server webhook implied |
| **Delivery** | 4-Digit Delivery Verification OTP Generation | **CONFIRMED** | High | Cryptographically generated 4-digit code stored in database |
| **Delivery** | Delivery Rider Authentication & JWT Session | **CONFIRMED** | High | Phone/Email + PBKDF2 password authentication returning JWT |
| **Delivery** | OTP Handover Verification for Order Completion | **CONFIRMED** | High | Delivery route requires matching OTP before marking DELIVERED |
| **Delivery** | COD Cash Settlement on Delivery Completion | **CONFIRMED** | High | System marks payment as `PAID` upon OTP delivery confirmation |
| **Admin** | Role-Based Access Control (RBAC) | **CONFIRMED** | High | Roles: `SUPERADMIN`, `ADMIN`, `STAFF`, `CUSTOMER`, `RIDER` |
| **Admin** | Dual-Tier Admin Permissions (Edit vs Toggle) | **CONFIRMED** | High | Normal admin can only toggle sales; superadmin edits details |
| **Admin** | Brute-Force Rate Limiting | **CONFIRMED** | High | 5 attempts / 15 min for admin; 10 attempts / min for checkout |
| **Admin** | Secure HttpOnly Session Cookies | **CONFIRMED** | High | Cookie `admin_token`, `httpOnly: true`, `sameSite: strict` |
| **Storage** | Object Storage for Product Media (Cloudflare R2 / S3) | **CONFIRMED** | High | S3-compatible SDK upload, presigned/CDN URLs, delete on update |
| **Notifications** | Transactional Order Confirmation Email (SMTP) | **CONFIRMED** | High | HTML email dispatched with item breakdown & delivery schedule |
| **Notifications** | Order Cancellation & Delivery Confirmation Emails | **CONFIRMED** | High | Automated email triggers on order state transition |
| **Notifications** | SMS / WhatsApp Direct Gateways | **NOT_IMPLEMENTED** | High | No direct SMS API integration observed; email is primary |
| **Inventory** | Automated Real-Time Stock Decrementing | **INFERRED** | Medium | Item availability toggled manually; stock counts inferred |
| **Inventory** | Concurrent Stock Reservation with DB Row Locking | **UNKNOWN** | Low | Cannot be confirmed from public behavior; requires design |

---

## 3. Observable Architecture & System Boundaries

### 3.1 Network Topology & Execution Environment
```
[ Customer Browser ]         [ Mobile / Rider App ]        [ Admin Dashboard ]
        │                             │                            │
        ▼                             ▼                            ▼
  HTTPS (Port 443)              HTTPS (Port 443)             HTTPS (Port 443)
        │                             │                            │
        └──────────────────────┬──────┴────────────────────────────┘
                               ▼
            ┌──────────────────────────────────────┐
            │       Next.js App Router Server      │
            │   (Node.js Runtime / Serverless)     │
            │                                      │
            │  • In-Memory Catalog Cache (60s TTL) │
            │  • Sliding-Window Rate Limiter       │
            │  • Zod Input Validation              │
            │  • Authoritative Pricing Engine      │
            │  • PBKDF2 / JWT Auth Engine          │
            └──────────────────┬───────────────────┘
                               │
       ┌───────────────────────┼─────────────────────────┐
       ▼                       ▼                         ▼
┌──────────────┐      ┌──────────────────┐      ┌─────────────────┐
│ Neon / PG DB │      │ Razorpay Gateway │      │ Cloudflare R2   │
│  (Port 443/  │      │  (Payment Orders │      │  (Product Media │
│   HTTP SQL)  │      │   & Refunds API) │      │   CDN Storage)  │
└──────────────┘      └──────────────────┘      └─────────────────┘
```

### 3.2 Security Boundaries & Threat Mitigations

#### 1. Price Tampering Immunity
* **Threat**: A malicious customer alters the client JavaScript or submits an intercept request with a manipulated price (e.g., `price: 1.00`).
* **Observable Defense**: The server completely ignores all price and discount values passed in the client payload. The server reads only `productId`, `weight`, and `quantity`, querying its authoritative database/catalog, and calculating subtotals, SGST, CGST, and totals. Razorpay order generation is executed strictly against the server-computed amount.

#### 2. Payment Spoofing & Order Swapping
* **Threat**: An attacker completes a payment for a cheap order (₹300) and attempts to submit the resulting `razorpay_payment_id` and signature against an expensive order (₹5,000).
* **Observable Defense**: 
  - The verification handler strictly asserts `order.razorpayOrderId === razorpay_order_id`.
  - The HMAC-SHA256 signature is evaluated using `crypto.timingSafeEqual` to prevent timing analysis attacks.
  - Verification is strictly server-to-server; a client-reported success status is rejected without valid cryptographic proof.

#### 3. Checkout Idempotency & Double Billing
* **Threat**: Unstable mobile connections causing users to click "Pay Now" repeatedly, or network retries creating duplicate database records and double payment intents.
* **Observable Defense**: The server accepts an optional or generated `idempotencyKey`. If an order exists under this key, the existing order is returned immediately without spawning a duplicate order or duplicate Razorpay intent.

#### 4. Delivery Proof & Fake Delivery Defense
* **Threat**: A delivery rider marks an order as delivered without physically reaching the customer.
* **Observable Defense**: A random 4-digit numeric OTP is generated at order creation and sent privately to the customer. The rider application must submit this OTP to `POST /api/delivery/orders/[id]/deliver` to complete the handover.

---

## 4. Reverse-Engineered Business Workflows

### 4.1 Order Placement & Online Payment Flow
```
Customer                  Storefront API            Razorpay Gateway             Database
   │                             │                         │                        │
   ├── 1. Submit Cart & Addr ───>│                         │                        │
   │                              ├── 2. Validate Zod      │                        │
   │                              ├── 3. priceOrder()      │                        │
   │                              │      (Server Authority)│                        │
   │                              ├── 4. Orders.create() ──┼───────────────────────>│
   │                              │                        │   (Status: PENDING)    │
   │                              ├── 5. Create Order ────>│                        │
   │                              │<── 6. rzp_order_id ────┤                        │
   │                              ├── 7. Save rzp_order_id ┼───────────────────────>│
   │<── 8. Return rzp_order_id ───┤                        │                        │
   │                             │                         │                        │
   ├── 9. Launch Checkout SDK ──>│                         │                        │
   │<── 10. Pay Success ─────────┤                         │                        │
   │                             │                         │                        │
   ├── 11. verify-payment ──────>│                         │                        │
   │   (id, rzp_pay_id, sig)     ├── 12. Constant-Time     │                        │
   │                             │       HMAC Check        │                        │
   │                             ├── 13. Mark PAID ────────┼───────────────────────>│
   │                             │       (Status:CONFIRMED)│                        │
   │                             ├── 14. Send Email ───────┼──> [SMTP Server]       │
   │<── 15. Order Confirmed ─────┤                         │                        │
```

### 4.2 Cash on Delivery (COD) Flow
```
Customer                  Storefront API                                         Database
   │                             │                                                  │
   ├── 1. Submit Cart (COD) ────>│                                                  │
   │                              ├── 2. Check subtotal >= ₹1,000                   │
   │                              │      (Reject if < ₹1,000)                       │
   │                              ├── 3. priceOrder() Server Recompute              │
   │                              ├── 4. Generate 4-digit Delivery OTP              │
   │                              ├── 5. Create Order (Status: CONFIRMED,           │
   │                              │      Payment: PENDING, Method: COD) ───────────>│
   │                              ├── 6. Send Order Confirmation Email              │
   │<── 7. Order Placed ─────────┤                                                  │
```

### 4.3 Order Cancellation & Automated Refund Flow
```
Admin / Customer           Admin Order API          Razorpay API                 Database
   │                             │                         │                        │
   ├── 1. Request Cancel ───────>│                         │                        │
   │      (orderId, reason)      ├── 2. Lookup Order       │                        │
   │                             ├── 3. If Paid Online:    │                        │
   │                             │      createRefund() ───>│                        │
   │                             │<───── Refund Confirmed ─┤                        │
   │                             ├── 4. Update Order:      │                        │
   │                             │      Status: CANCELLED  │                        │
   │                             │      Payment: REFUNDED ─┼───────────────────────>│
   │                             ├── 5. Send Cancel Email ─┼──> [Customer Email]    │
   │<── 6. Refund & Cancel Done ─┤                         │                        │
```

---

## 5. Technical Decisions for Reimplementation

1. **Framework**: Next.js 15+ (App Router) with Node.js runtime for critical cryptographic operations (`node:crypto`).
2. **Database & ORM**: PostgreSQL paired with Prisma ORM. Models will utilize `Decimal(10, 2)` or integer minor units to guarantee zero floating-point rounding errors.
3. **Data Caching**: Tier-1 In-memory cache with 60-second revalidation for product catalog reads, with automatic cache bypass on all mutation and transactional APIs.
4. **Clean Code & Independent Branding**: The re-implemented application is designated **"Artisan Confections"** (`artisan-cake-commerce`), employing clean modular architecture with zero references or dependencies to legacy assets.
