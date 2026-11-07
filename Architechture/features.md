# Functional Features & Application Capabilities

## 1. Executive Summary

This document defines the functional capabilities, business workflows, and feature sets for the artisanal cake and confection commerce platform. Every feature is architected for high resilience, zero inventory overselling, real-time catalog responsiveness, and clean administrative control.

---

## 2. Feature Matrix Overview

| Module | Core Features | Target Persona | Primary Technical Layer |
| :--- | :--- | :--- | :--- |
| **Storefront & Catalog** | Dynamic browsing, dietary filters, live pricing, search | Guest & Customer | Next.js App Router, SSR, In-Memory TTL Cache |
| **Custom Cake Studio** | Bespoke designer, photo upload, quote lifecycle | Customer & Decorators | Cloudflare R2 Pre-Signed S3, Custom Cake State Machine |
| **Pricing & Checkout** | Authoritative pricing, slot capacity reservation, COD limits | Customer | Server-side Decimal math, PostgreSQL Row Locking |
| **Payment & Settlement** | Razorpay UPI/Cards, webhook sync, auto-refunds | Customer & Finance | Razorpay Node SDK, HMAC-SHA256 Webhooks |
| **Order Tracking** | Real-time milestone tracker, 4-digit OTP handover | Customer & Recipient | Next.js API Routes, Cryptographic OTP Generator |
| **Kitchen Operations** | Daily slot fulfillment sheets, preparation queues | Bakery Staff & Chefs | Admin Dashboard, Grouped Aggregation Queries |
| **Admin Control** | Catalog CRUD, pause sales switch, cancellation refunds | Store Managers | RBAC Middleware, Server Cache Invalidation |
| **Delivery Logistics** | Rider mobile assignment, geocoded routing, OTP verification | Delivery Fleet | Rider REST API, JWT Authentication |

---

## 3. Storefront & Catalog Experience

### 3.1 Dynamic Category & Product Browsing
- **Category Hierarchy**: Deep-linkable categories (e.g., Signature Cakes, Cheesecakes, Pastries, Festive Hampers) with metadata and sort ordering.
- **Dietary Filter Engine**:
  - Instant toggle between **All Items**, **100% Eggless**, and **Contains Egg**.
  - Secondary filter facets: weight variants (500g, 1kg, 2kg, Custom), flavor profiles (Belgian Chocolate, Fresh Fruit, Coffee, Red Velvet), and preparation lead times.
- **Search & Auto-Suggest**:
  - Sub-50ms search powered by indexed PostgreSQL full-text search across titles, descriptions, and variant tags.

### 3.2 Authoritative Real-Time Pricing
- **Zero Static Stale Prices**: Customer-facing pricing is rendered from an in-memory cached database layer with a 60-second TTL.
- **Dynamic Promotional Offers**:
  - Shows struck-through original base price alongside active discounted price if an active `ProductOffer` exists.
  - Automatically calculates and renders the exact percentage saved (e.g., "Save 15%").
- **Preparation Lead-Time Enforcer**:
  - Each item carries an intrinsic `prep_time_hours` (e.g., 4 hours for standard sponges, 24 hours for fondant sculptures).
  - The date-time picker automatically disables delivery slots earlier than `currentTime + prep_time_hours`.

### 3.3 "Pause Sales" Instant Cutoff
- If the kitchen reaches maximum baking throughput or runs out of specific imported ingredients (e.g., mascarpone cheese), the admin toggles `is_available = false`.
- The product page immediately reflects "Temporarily Sold Out", disables cart addition, and alerts in-flight checkouts.

---

## 4. Custom Cake Studio & Bespoke Inquiries

### 4.1 Multi-Step Bespoke Inquiry Builder
Customers planning weddings, birthdays, or corporate celebrations can design custom multi-tier creations:
1. **Event Logistics**: Event date, delivery time window, and target venue address.
2. **Portion & Sizing Calculator**: Dynamic guest count slider calculates recommended weight (e.g., 25 guests $\rightarrow$ 2.5kg to 3kg multi-tier).
3. **Flavors & Dietary Preferences**: Selection of cake base, filling, frosting, and eggless/dairy-free flags.
4. **Design Reference Upload**:
   - Direct-to-storage photo upload using pre-signed Cloudflare R2 / S3 URLs.
   - Restricts file sizes to $\le 10\text{ MB}$ and validates MIME types (`image/jpeg`, `image/png`, `image/webp`).
5. **Special Instructions**: Fondant figurine specifications, color palette codes, and custom acrylic toppers.

### 4.2 Quote & Conversion Lifecycle
```mermaid
stateDiagram-v2
    [*] --> SUBMITTED : Customer submits brief
    SUBMITTED --> UNDER_REVIEW : Master baker reviews feasibility
    UNDER_REVIEW --> QUOTED : Admin sets quote & notes
    QUOTED --> APPROVED : Customer accepts quote
    QUOTED --> REJECTED : Customer declines or expires
    APPROVED --> CONVERTED_TO_ORDER : One-click checkout link generated
    CONVERTED_TO_ORDER --> [*]
```
- **Automated Customer Dispatch**: When an admin prices the request, the customer receives an SMS/WhatsApp and email containing a private review link.
- **One-Click Order Conversion**: Accepting the quote pre-populates an authoritative checkout session with the custom price and reference details.

---

## 5. Pricing Engine & Cart Business Rules

### 5.1 Server-Side Price Integrity
- **Absolute Rule**: The server never trusts client-submitted unit prices or line-item totals.
- When `/api/orders/place` or `/api/razorpay/create-order` is called:
  1. All line items are resolved against live PostgreSQL database variant records.
  2. Active promotions are evaluated.
  3. The 5% GST tax is computed using exact 2-decimal rounding.
  4. If client totals deviate by more than $\pm ₹0.01$, the transaction is aborted with `PRICE_MISMATCH`.

### 5.2 Strict Cart Business Rules
1. **Minimum Order Barrier**:
   - Order subtotal must be $\ge ₹300.00$. Checkouts below this amount are rejected with `MINIMUM_ORDER_SUBTOTAL_NOT_MET`.
2. **Cash on Delivery (COD) Safeguard**:
   - COD is restricted to orders with total subtotal $\le ₹1,000.00$. High-value cakes requiring customized baking must be prepaid online.
3. **Per-Item Cake Inscriptions**:
   - Maximum 35 characters per cake inscription message.
   - Inscriptions are sanitized against XSS and stored immutably on the `OrderItem` record.

---

## 6. Delivery Slot Logistics & Capacity Locking

### 6.1 Kitchen Slot Management
Orders are fulfilled across distinct daily delivery windows:
- Morning: `10:00 AM - 01:00 PM`
- Afternoon: `02:00 PM - 06:00 PM`
- Evening: `06:00 PM - 09:00 PM`

### 6.2 Atomic Concurrency Protection
- Each slot possesses a hard ceiling (default: 30 deliveries per window).
- During the atomic database checkout transaction, the slot is locked:
  ```sql
  SELECT reserved_count, capacity_limit 
  FROM delivery_slots 
  WHERE slot_date = $1 AND time_window = $2 
  FOR UPDATE;
  ```
- If `reserved_count >= capacity_limit`, the transaction immediately aborts with `SLOT_CAPACITY_EXCEEDED`, preventing kitchen overbooking.

---

## 7. Payment Lifecycle & Webhook Reconciliation

### 7.1 Razorpay Online Flow
1. Client initiates checkout $\rightarrow$ Server calculates authoritative total $\rightarrow$ Creates Razorpay Order (`amount * 100` paise).
2. Customer completes payment via Razorpay Modal (UPI Intent, Google Pay, PhonePe, NetBanking, Credit/Debit Cards).
3. Client submits `razorpay_payment_id`, `razorpay_order_id`, and `razorpay_signature`.
4. Server verifies HMAC-SHA256 signature using `RAZORPAY_KEY_SECRET`.
5. Upon successful signature verification, the order status advances to `CONFIRMED`.

### 7.2 Compensating Refund Safety Net
- If the signature is valid, but the internal database write fails (e.g., deadlock or connection dropped), the server initiates an automated compensating refund:
  ```typescript
  await razorpay.payments.refund(razorpay_payment_id, {
    speed: "optimum",
    notes: { reason: "COMPENSATING_REFUND_DB_COMMIT_FAILED" }
  });
  ```
- Customer receives an immediate refund confirmation, eliminating trapped funds.

### 7.3 Asynchronous Webhook Reconciliation
- Official server-to-server endpoint `/api/razorpay/webhook` listens for `payment.captured` and `payment.failed`.
- Verifies the `X-Razorpay-Signature` header.
- Resolves network drops where the customer closed their browser before the client verification request finished.

---

## 8. Doorstep Handover & 4-Digit Delivery OTP

```mermaid
sequenceDiagram
    autonumber
    actor Customer
    actor Rider
    participant Server as Platform Server
    participant SMS as SMS / WhatsApp Gateway

    Rider->>Server: Marks Order OUT_FOR_DELIVERY
    Server->>Server: Generates random 4-digit OTP (e.g., 4821)
    Server->>SMS: Dispatches OTP to Customer Phone
    SMS-->>Customer: "Your order is out for delivery. Share OTP 4821 with rider."
    Rider->>Customer: Arrives at Doorstep with Cake
    Customer->>Rider: Verbally shares OTP 4821
    Rider->>Server: Submits OTP via Rider App / Web UI
    alt OTP Matches
        Server->>Server: Status -> DELIVERED, records timestamp
        Server-->>Rider: Handover Confirmed
        Server-->>Customer: Order Completed Notification
    else OTP Incorrect
        Server-->>Rider: Invalid OTP Error (3 attempts max)
    end
```

- **Zero False Deliveries**: Riders cannot mark orders delivered without customer OTP verification.
- **COD Settlement**: For Cash on Delivery, the rider interface requires confirmation of exact cash collection before OTP verification can be finalized.

---

## 9. Kitchen Operations & Daily Fulfillment Sheet

### 9.1 Baker Dispatch Console
Bakery staff access a specialized dashboard view optimized for kitchen displays:
- **Filtering by Delivery Slot**: View all 10:00 AM - 01:00 PM orders in real-time.
- **Eggless Alert Badges**: Bright visual indicators differentiating 100% vegetarian eggless sponge preparations from standard cakes to prevent cross-contamination.
- **Cake Inscription Feed**: Large-font view of exact cake inscriptions to be piped by decorators.

### 9.2 Daily Production Export
- Generates print-ready production summaries and PDF delivery manifests with customer names, delivery addresses, recipient contact numbers, and assigned riders.

---

## 10. Audit Logging & Administrative Security

### 10.1 Immutable Audit Log
All sensitive administrative actions are logged to `audit_logs`:
- Variant price updates (logging old price vs new price).
- Availability toggles (pause / resume sales).
- Order status overrides and cancellations.
- Manual refund dispatches.
- Each log entry records `actor_id`, `actor_role`, `ip_address`, `timestamp`, and a structured JSON delta.

### 10.2 Role-Based Access Control (RBAC)
- **SUPERADMIN**: Full system access, database backups, staff credential provisioning.
- **ADMIN**: Product catalog management, pricing, coupon creation, cancellation approvals.
- **STAFF**: Kitchen queue management, order status progression (`CONFIRMED` $\rightarrow$ `BAKING` $\rightarrow$ `READY_FOR_PICKUP`).
- **RIDER**: Read-only access to assigned deliveries, OTP submission, and COD cash ledger.
