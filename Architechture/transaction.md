# Transaction Lifecycle & Concurrency Architecture

## 1. Executive Summary & Design Invariants

In high-demand artisanal cake commerce, transaction integrity is paramount. Peak festive events (Valentine's Day, Mother's Day, Christmas, New Year's Eve) trigger intense concurrent checkout traffic where multiple customers compete for identical stock variants and strictly limited delivery time windows.

This document outlines the transaction boundaries, database row-locking semantics, idempotency guarantees, and automated compensating refund mechanisms that ensure zero overselling, zero orphaned payments, and complete financial reconciliation.

---

## 2. The Core Transaction Invariant

Every checkout operation—whether Cash on Delivery (COD) or Razorpay Online Payment—must execute inside an **ACID-compliant atomic PostgreSQL transaction**:

```mermaid
flowchart TD
    Start([Checkout Triggered]) --> LockVariants[1. Lock & Verify Product Variants\n'SELECT ... FOR UPDATE']
    LockVariants -->|Variant Unavailable?| Abort1[ROLLBACK & Reject: VARIANT_UNAVAILABLE]
    
    LockVariants --> LockSlot[2. Lock Delivery Slot & Verify Capacity\n'SELECT ... FOR UPDATE']
    LockSlot -->|Capacity Exceeded?| Abort2[ROLLBACK & Reject: SLOT_CAPACITY_EXCEEDED]
    
    LockSlot --> IncSlot[3. Increment Slot 'reserved_count']
    IncSlot --> UpsertCustomer[4. Upsert Customer Record\n'users.upsert']
    UpsertCustomer --> CreateOrder[5. Create Authoritative Order Record\n'orders.create']
    CreateOrder --> SnapItems[6. Snapshot Line Items\n'order_items.createMany']
    SnapItems --> LinkPayment[7. Link Payment Record\n'payments.create']
    LinkPayment --> Commit([COMMIT TRANSACTION])

    Abort1 --> FailEnd([Return Error Response])
    Abort2 --> FailEnd
```

### Invariant Rules
1. **All-or-Nothing Commit**: If any step fails (e.g., variant out of stock, slot full, database constraint violation), PostgreSQL executes an immediate `ROLLBACK`. Zero partial orders or orphaned line items can ever be persisted.
2. **Deterministic Locking Order**: To eliminate database deadlocks during concurrent multi-item checkouts, variant IDs are always sorted alphabetically prior to locking:
   ```typescript
   const sortedVariantIds = [...new Set(items.map(i => i.variantId))].sort();
   ```

---

## 3. Atomic Checkout Implementation

### 3.1 Single-Transaction Code Implementation
```typescript
// lib/orders.ts
export async function createOrderAtomic(orderData: CreateOrderInput) {
  return await prisma.$transaction(async (tx) => {
    // Step 1: Pessimistic Row Lock on Delivery Slot
    if (orderData.deliveryDate && orderData.deliveryTimeWindow) {
      const slotRows: Array<{ reserved_count: number; capacity_limit: number }> = 
        await tx.$queryRaw`
          SELECT reserved_count, capacity_limit 
          FROM delivery_slots 
          WHERE slot_date = ${orderData.deliveryDate}::date 
            AND time_window = ${orderData.deliveryTimeWindow}
          FOR UPDATE
        `;

      if (slotRows.length > 0) {
        const slot = slotRows[0];
        if (slot.reserved_count >= slot.capacity_limit) {
          throw new OrderConcurrencyError(
            "SLOT_CAPACITY_EXCEEDED",
            `Delivery window "${orderData.deliveryTimeWindow}" on ${orderData.deliveryDate} is fully booked.`
          );
        }
        // Increment slot capacity
        await tx.$executeRaw`
          UPDATE delivery_slots 
          SET reserved_count = reserved_count + 1 
          WHERE slot_date = ${orderData.deliveryDate}::date 
            AND time_window = ${orderData.deliveryTimeWindow}
        `;
      }
    }

    // Step 2: Pessimistic Row Lock on Product Variants (Alphabetical to prevent deadlocks)
    const sortedVariantIds = [...new Set(orderData.items.map(i => i.variantId))].sort();
    for (const variantId of sortedVariantIds) {
      const lockedRows: Array<{ id: string; is_available: boolean; price_inr: string }> = 
        await tx.$queryRaw`
          SELECT id, is_available, price_inr 
          FROM product_variants 
          WHERE id = ${variantId}::uuid 
          FOR UPDATE
        `;

      if (!lockedRows.length || !lockedRows[0].is_available) {
        throw new OrderConcurrencyError(
          "VARIANT_UNAVAILABLE",
          `One or more requested cake variants are no longer available.`
        );
      }
    }

    // Step 3: Upsert Customer Record
    const user = await tx.user.upsert({
      where: { email: orderData.customerEmail },
      update: {
        fullName: orderData.customerName,
        phone: orderData.customerPhone,
      },
      create: {
        email: orderData.customerEmail,
        fullName: orderData.customerName,
        phone: orderData.customerPhone,
        role: "CUSTOMER",
      },
    });

    // Step 4: Create Order with Snapshotted Items & Payment
    const order = await tx.order.create({
      data: {
        orderNumber: orderData.orderNumber,
        userId: user.id,
        status: orderData.status || "PENDING",
        subtotal: orderData.subtotal,
        taxAmount: orderData.taxAmount,
        deliveryFee: orderData.deliveryFee,
        discountAmount: orderData.discountAmount,
        totalAmount: orderData.totalAmount,
        paymentMethod: orderData.paymentMethod,
        paymentStatus: orderData.paymentStatus,
        deliveryDate: new Date(orderData.deliveryDate),
        deliveryTimeWindow: orderData.deliveryTimeWindow,
        customerName: orderData.customerName,
        customerEmail: orderData.customerEmail,
        customerPhone: orderData.customerPhone,
        deliveryAddress: orderData.deliveryAddress,
        customMessage: orderData.customMessage,
        deliveryOtp: generateSecureOtp(),
        items: {
          create: orderData.items.map((i) => ({
            productId: i.productId,
            variantId: i.variantId,
            productTitle: i.title,
            variantLabel: i.variantLabel,
            unitPrice: i.unitPrice,
            quantity: i.quantity,
            subtotal: i.subtotal,
            isEggless: i.isEggless,
            customMessage: i.customMessage,
          })),
        },
        payment: {
          create: {
            amount: orderData.totalAmount,
            paymentMethod: orderData.paymentMethod,
            paymentStatus: orderData.paymentStatus,
            razorpayOrderId: orderData.razorpayOrderId,
            razorpayPaymentId: orderData.razorpayPaymentId,
            razorpaySignature: orderData.razorpaySignature,
          },
        },
      },
      include: {
        items: true,
        payment: true,
      },
    });

    return order;
  }, {
    timeout: 5000, // 5 second maximum transaction lifetime
  });
}
```

---

## 4. The Compensating Refund Safety Net (Two-Phase Failure Recovery)

Because third-party payment gateways (Razorpay, Stripe) do not participate in database distributed two-phase commit (2PC) transactions, a critical failure mode exists:
> **Failure Scenario**: The customer pays money $\rightarrow$ Gateway captures funds $\rightarrow$ Webhook or Verification arrives at our server $\rightarrow$ Database write fails (deadlock, timeout, network disconnect).

Without a compensating transaction, the customer is billed while no order exists in the bakery kitchen.

### 4.1 Compensating Refund Architecture

```mermaid
sequenceDiagram
    autonumber
    actor Customer
    participant Gateway as Razorpay API
    participant Server as Verification Route (/api/razorpay/verify-payment)
    participant DB as PostgreSQL

    Customer->>Gateway: Submits Payment & Captures ₹1,200.00
    Gateway-->>Customer: Returns { razorpay_payment_id, signature }
    Customer->>Server: POST /verify-payment
    Server->>Server: Verifies HMAC-SHA256 Signature (SUCCESS)
    
    Server->>DB: BEGIN Transaction
    Note over DB: DB Deadlock / Connection Severed!
    DB-->>Server: ERROR: Transaction Aborted / Rollback
    
    Note over Server: CRITICAL FAIL-SAFE ACTIVATED
    Server->>Gateway: POST /v1/payments/{payment_id}/refund { speed: "optimum" }
    Gateway-->>Server: 200 OK { refund_id: "rfnd_9921", status: "processed" }
    
    Server-->>Customer: 409 Conflict { error: "TRANSACTION_ROLLBACK", refundId: "rfnd_9921", message: "Slot filled or database error. Funds automatically refunded." }
```

### 4.2 Production Verification Code
```typescript
// app/api/razorpay/verify-payment/route.ts
try {
  // 1. Verify HMAC Signature
  const expectedSignature = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest("hex");

  if (expectedSignature !== razorpay_signature) {
    return NextResponse.json({ success: false, error: "INVALID_SIGNATURE" }, { status: 400 });
  }

  // 2. Execute Atomic Commit in PostgreSQL
  const updatedOrder = await prisma.$transaction(async (tx) => {
    // ... update order & payment records ...
  });

  return NextResponse.json({ success: true, order: updatedOrder });
} catch (dbError) {
  // 3. Automated Compensating Refund Trigger
  console.error("Database commit failed after payment capture. Triggering compensating refund:", dbError);
  
  try {
    const refund = await razorpay.payments.refund(razorpay_payment_id, {
      speed: "optimum",
      notes: {
        reason: "COMPENSATING_REFUND_DB_COMMIT_FAILED",
        orderId: razorpay_order_id,
      },
    });

    return NextResponse.json({
      success: false,
      error: "ORDER_COMMIT_FAILED_REFUND_ISSUED",
      message: "Order could not be committed. Your payment was automatically refunded.",
      refundId: refund.id,
    }, { status: 409 });
  } catch (refundError) {
    console.error("CRITICAL: Failed to issue automated compensating refund!", refundError);
    return NextResponse.json({
      success: false,
      error: "CRITICAL_PAYMENT_RECONCILIATION_REQUIRED",
      message: "Payment captured but order creation failed. Please contact support immediately.",
    }, { status: 500 });
  }
}
```

---

## 5. Idempotency & Duplicate Request Protection

### 5.1 Idempotency Key Pipeline
- To prevent duplicate orders caused by impatient users double-tapping the "Place Order" button or network timeouts retrying requests:
- Each checkout submission generates a unique, client-side cryptographic `Idempotency-Key` (UUIDv4).
- The key is sent in the request header:
  `Idempotency-Key: c9b2f672-04e3-4c91-91a5-827d09b62a63`

### 5.2 Server Idempotency Cache
1. When a request with an `Idempotency-Key` arrives:
   - Server checks `payments.razorpay_order_id` or an in-memory key cache.
2. If the key exists and the previous transaction succeeded:
   - The server skips re-executing the transaction and returns the previously generated order object.
3. If the key is currently processing:
   - Returns a `409 Conflict: REQUEST_ALREADY_IN_FLIGHT`.

---

## 6. Deadlock Prevention & Performance Governance

| Strategy | Implementation Details |
| :--- | :--- |
| **Alphabetical Sorting** | All variant IDs are sorted alphabetically before executing `FOR UPDATE` queries to prevent cross-transaction lock dependency cycles. |
| **Pessimistic vs Optimistic** | Pessimistic locking (`FOR UPDATE`) is used for finite daily slots and scarce physical inventory. Eliminates retry thrashing during peak holiday traffic. |
| **Strict Timeouts** | Database transactions are capped at 5,000ms. Long-running locks are aborted automatically to protect connection pool health. |
| **Connection Pooling** | Neon / PostgreSQL connection pool is tuned for low idle timeouts (10s) and a max pool size scaled to worker thread concurrency. |
