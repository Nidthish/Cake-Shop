# Admin Portal Architecture & Operational Management

## 1. System Overview & Role Hierarchy

The administrative portal provides complete operational governance over catalog management, kitchen queue scheduling, delivery dispatch, financial reconciliation, and bespoke cake inquiries.

### 1.1 Role-Based Access Control (RBAC) Matrix

| Permission / Capability | SUPERADMIN | ADMIN | STAFF (Kitchen) | RIDER |
| :--- | :---: | :---: | :---: | :---: |
| **Catalog CRUD & Base Pricing** | Yes | Yes | Read Only | No |
| **Emergency Pause Sales Switch** | Yes | Yes | Yes | No |
| **Order View & Slot Dispatch** | Yes | Yes | Yes | Assigned Only |
| **Baking Queue Status Updates** | Yes | Yes | Yes | No |
| **Rider Assignment** | Yes | Yes | No | No |
| **Doorstep Delivery OTP Verification**| Yes | Yes | No | Yes |
| **Custom Cake Quoting & Approval** | Yes | Yes | Read Only | No |
| **Cancellations & Automated Refunds**| Yes | Yes | No | No |
| **User Role & Staff Management** | Yes | No | No | No |
| **Audit Log Inspection** | Yes | Read Only | No | No |

---

## 2. Authentication & Admin Security Boundaries

### 2.1 Session Architecture
- **Stateless JWT with Secure Cookie**:
  - The admin session is sealed in an `__Secure-admin-token` HTTP-only, `SameSite=Strict`, `Secure` cookie.
  - Contains claims: `{ userId, email, role, iat, exp }` with a maximum TTL of 8 hours.
- **Middleware Guard Pipeline**:
  - Route pattern `/admin/*` and `/api/admin/*` passes through Next.js edge middleware.
  - Unauthenticated requests are redirected to `/admin/login`.
  - Unauthorized roles (e.g., `STAFF` attempting to issue refunds) receive an immediate `403 Forbidden` JSON response.

### 2.2 Tamper-Proof Audit Trail
Any administrative mutation (POST, PUT, PATCH, DELETE) automatically triggers an entry in `audit_logs`:
```typescript
await tx.auditLog.create({
  data: {
    actorId: session.userId,
    actorRole: session.role,
    action: "UPDATE_PRODUCT_PRICE",
    entityType: "ProductVariant",
    entityId: variantId,
    oldValues: { price: 850.00 },
    newValues: { price: 950.00 },
    ipAddress: request.headers.get("x-forwarded-for") || "127.0.0.1",
  },
});
```

---

## 3. Product Catalog Management

```mermaid
flowchart TD
    Admin[Admin User] -->|Mutates Product / Price / Variants| API[/api/admin/products/:id/]
    API -->|Validates Input with Zod| DB[(PostgreSQL Database)]
    API -->|Logs Mutation| Audit[(Audit Logs)]
    API -->|Triggers Cache Invalidation| CachePurge[invalidateProductCache]
    CachePurge -->|Clears In-Memory Store| NodeCache[Catalog TTL Cache]
    NodeCache -->|Next Client Request| FreshRead[Reads Live PostgreSQL Data]
```

### 3.1 Catalog CRUD Specifications
- **Product Creation & Modification**:
  - `title`, `slug`, `category_id`, `description`, `prep_time_hours`, `is_eggless`, `has_eggless_option`.
  - Image media management with pre-signed upload URLs to Cloudflare R2 / S3.
- **Variant Management**:
  - Defines SKU, weight (e.g., `500g`, `1kg`, `2kg`), dietary flag (`is_eggless`), and `price_inr`.
  - Validates `price_inr > 0` and ensures SKUs are globally unique.
- **Dynamic Offer Scheduling**:
  - Set temporary promotional discounts with start and end timestamps.
  - Automated calculation of discounted prices on the client side with authoritative server-side enforcement.

### 3.2 The "Pause Sales" Emergency Switch
When a bakery runs low on specialized ingredients (e.g., fresh strawberries or mascarpone) or baking capacity is exhausted:
1. Admin toggles `is_available = false` on the product record via `/api/admin/products/[id]/pause`.
2. The server executes:
   ```typescript
   await prisma.product.update({
     where: { id: productId },
     data: { isAvailable: false },
   });
   invalidateProductCache();
   ```
3. The catalog cache is cleared immediately.
4. Any active shopper attempting to add the item or proceed to checkout receives:
   ```json
   {
     "success": false,
     "error": "PRODUCT_UNAVAILABLE",
     "message": "This cake is temporarily paused and cannot be ordered at this time."
   }
   ```

---

## 4. Order Management & Kitchen Fulfillment

### 4.1 Slot-Based Kitchen Queue
Bakery chefs utilize the fulfillment dashboard filtered by date and delivery slot:
- **Morning Slot (10:00 AM - 01:00 PM)**
- **Afternoon Slot (02:00 PM - 06:00 PM)**
- **Evening Slot (06:00 PM - 09:00 PM)**

### 4.2 Visual Indicators & Dietary Separation
- **Green Eggless Badge**: Visually isolates 100% vegetarian preparations to avoid prep cross-contamination.
- **Inscriptions & Custom Messages**: Prominently displays custom piped messages (e.g., *"Happy 30th Birthday Rahul!"*).
- **Preparation Countdown**: Real-time counter indicating time remaining before the delivery window commences.

### 4.3 Kitchen State Machine Progression
```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> CONFIRMED : Payment Captured / COD Accepted
    CONFIRMED --> BAKING : Kitchen Starts Prep
    BAKING --> READY_FOR_PICKUP : Cake Boxed & Chilled
    READY_FOR_PICKUP --> OUT_FOR_DELIVERY : Rider Assigned & Departs
    OUT_FOR_DELIVERY --> DELIVERED : 4-Digit OTP Verified
```

---

## 5. Cancellation & Compensating Refund Workflow

### 5.1 Cancellation Policies
- Orders in `PENDING` or `CONFIRMED` status can be cancelled by an Admin or Customer.
- Once an order enters `BAKING`, customer cancellation is locked; only an Admin may override with a logged justification.

### 5.2 Automated Payment Gateway Refund
When an online-paid order is cancelled by an administrator:
```typescript
// 1. Fetch Payment record
const payment = await prisma.payment.findUnique({ where: { orderId } });

if (payment && payment.paymentMethod === "ONLINE" && payment.paymentStatus === "CAPTURED") {
  // 2. Call Razorpay Refund API
  const refund = await razorpay.payments.refund(payment.razorpayPaymentId, {
    amount: Math.round(Number(payment.amount) * 100), // in paise
    speed: "optimum",
    notes: {
      orderId: order.id,
      orderNumber: order.orderNumber,
      cancelledBy: session.userEmail,
      reason: cancellationReason,
    },
  });

  // 3. Atomically update records
  await prisma.$transaction([
    prisma.order.update({
      where: { id: orderId },
      data: { status: "CANCELLED", cancellationReason },
    }),
    prisma.payment.update({
      where: { orderId },
      data: {
        paymentStatus: "REFUNDED",
        refundId: refund.id,
        refundStatus: refund.status,
        refundAmount: payment.amount,
      },
    }),
  ]);
}
```
- Eliminates manual banking interventions and ensures compliance with consumer finance regulations.

---

## 6. Custom Cake Studio Administration

### 6.1 Reviewing Inbound Bespoke Inquiries
Administrators access custom cake inquiries via `/admin/custom-cakes`:
- **Brief Details**: Event date, estimated guests, flavor choices, and structural notes.
- **Customer Reference Visuals**: High-resolution image preview loaded directly from secure Cloudflare R2 storage.

### 6.2 The Quoting Workflow
1. The chef/admin calculates the required weight, labor hours, and specialty ingredients.
2. Admin enters `estimated_quote` (e.g., `₹3,500.00`) and internal preparation notes.
3. Upon clicking **"Send Quote"**:
   - Status transitions from `SUBMITTED` $\rightarrow$ `QUOTED`.
   - The platform sends a tailored email/WhatsApp notification with a direct checkout link.
4. When the customer accepts, the system automatically converts the inquiry into an authoritative `Order` linked to the custom quote.

---

## 7. Delivery Slot Capacity & Blackout Scheduling

### 7.1 Dynamic Capacity Allocation
- Store managers can adjust delivery limits per slot (e.g., increasing capacity from 30 to 50 on Valentine's Day or Mother's Day).
- The system prevents reducing capacity below current `reserved_count`.

### 7.2 Kitchen Blackout Days
- Enables full-day or slot-specific shutdowns for scheduled equipment sanitation, holidays, or private catering events.
- Blacked-out slots are immediately hidden on the customer-facing date selector.
