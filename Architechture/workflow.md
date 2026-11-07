# System Operational Workflows Specification

## 1. Overview & Operational Philosophy

This document defines the complete end-to-end operational workflows of the cake-commerce platform. It models the operational journey across all primary system actors:
* **The Customer**: Discovery, custom design, cart checkout, online/COD settlement, tracking.
* **The Kitchen & Bakery Operations**: Order confirmation, kitchen queue, artisanal baking, packaging.
* **The Delivery Rider**: Dispatch assignment, route transit, recipient verification via OTP, cash collection.
* **The System Engine**: Real-time pricing recomputation, concurrency row locking, automated compensating refunds, transactional notifications.

---

## 2. Core Operational Workflows

### 2.1 Workflow 1: Customer Discovery & Catalog Navigation
```mermaid
sequenceDiagram
    autonumber
    actor Customer
    participant CDN as Edge / Browser Cache
    participant Server as Next.js App Router
    participant RAM as In-Memory Catalog Cache (60s TTL)
    participant DB as PostgreSQL (Neon)

    Customer->>CDN: Navigates to /cakes or category page
    CDN->>Server: Request Catalog Page
    Server->>RAM: Check getCachedCatalog()
    
    alt Cache HIT (Valid & Age < 60s)
        RAM-->>Server: Return 133+ Products (<2ms)
    else Cache MISS or Expired
        Server->>DB: Query Active Products + Variants (is_active = true)
        DB-->>Server: Return Active Catalog Records
        Server->>RAM: Store in RAM with current timestamp
    end
    
    Server-->>Customer: Render High-Speed Catalog View
```

1. **Client Request**: The customer accesses `/cakes`, `/bento-cake`, `/wedding-cakes`, `/first-birthday`, `/dry-cakes`, or `/snacks`.
2. **Cache Evaluation**: The backend queries the in-memory catalog cache (`getCachedCatalog()`). If warm (<60s old), items return in <2ms.
3. **Database Fallback**: If cold or invalidated by an admin update, it queries PostgreSQL, populates the cache, and serves the client.
4. **Dietary Filtering**: The client toggles dietary preferences (Eggless vs. With Egg). Bento cakes default strictly to With Egg unless designated as eggless by an admin.

---

### 2.2 Workflow 2: Custom Cake Studio Order Flow
```mermaid
flowchart TD
    A[Customer enters Custom Cake Studio] --> B[Select Theme / Occasion]
    B --> C[Choose Flavor & Dietary Preference]
    C --> D[Select Tiers or Target Weight]
    D --> E[Upload Reference Image / Video]
    E --> F[Enter Custom Message & Delivery Schedule]
    F --> G[Submit Custom Cake Request]
    G --> H[Saved to DB: custom_cake_requests (PENDING_QUOTE)]
    H --> I[WhatsApp Direct Bridge with Reference Summary]
    H --> J[Admin Reviews & Submits Formal Price Quote]
```

1. **Custom Specification**: Customers specify their design requirements (weight, tiers, flavor, dietary preference).
2. **Media Reference Upload**: Customer uploads reference design photos/videos (stored on Cloudflare R2 / S3 storage).
3. **Dual Submission**:
   - Persisted to PostgreSQL (`custom_cake_requests` table with status `PENDING_QUOTE`).
   - Generates a pre-formatted WhatsApp consultation link enabling immediate direct engagement with the head pastry chef.
4. **Admin Quotation**: Operations staff review the reference media in the Admin Portal, assign a custom price, and notify the customer.

---

### 2.3 Workflow 3: Shopping Cart & Server-Side Dynamic Pricing
```mermaid
flowchart LR
    A[Client Cart Payload] --> B[Server Discards Client Prices]
    B --> C[Fetch Authoritative Unit Price from DB/Cache]
    C --> D[Apply Dietary Invariant: Eggless Discards 1kg Free Offer]
    D --> E[Calculate Line Totals: round(unitPrice * quantity)]
    E --> F[Calculate Subtotal: sum(lineTotals)]
    F --> G{Subtotal >= ₹300?}
    G -- No --> H[Reject: MIN_ORDER_NOT_MET]
    G -- Yes --> I[Compute SGST 2.5% + CGST 2.5%]
    I --> J[Apply Free Delivery: deliveryFee = 0.00]
    J --> K[Compute Grand Total]
```

1. **Zero-Trust Input**: The client submits line item IDs, weight options, and quantities. Client-submitted prices and totals are discarded.
2. **Authoritative Resolution**: The backend resolves unit prices via `getAuthoritativeProduct(productId)`.
3. **Promotional Invariants**:
   - The "Buy 1kg Get 1/2kg Free" offer applies **strictly to With-Egg cakes**. If `eggPreference === "eggless"`, the offer is automatically cleared.
4. **Tax Mathematics**:
   $$\text{subtotal} = \text{round}_2\left(\sum (\text{unitPrice} \times \text{quantity})\right)$$
   $$\text{sgst} = \text{round}_2(\text{subtotal} \times 0.025), \quad \text{cgst} = \text{round}_2(\text{subtotal} \times 0.025)$$
   $$\text{tax} = \text{sgst} + \text{cgst} \quad (5\%\text{ Bakery GST})$$
   $$\text{total} = \text{subtotal} + \text{tax} + \text{deliveryFee}$$

---

### 2.4 Workflow 4: Secure Checkout & Payment Processing

#### Path A: Razorpay Online Payment Flow
```mermaid
sequenceDiagram
    autonumber
    actor Customer
    participant Server as Next.js API
    participant DB as PostgreSQL
    participant RZP as Razorpay Gateway

    Customer->>Server: POST /api/razorpay/create-order
    Server->>Server: Validate Zod (Phone: 10-digits, PIN: 6-digits, Schedule)
    Server->>Server: priceOrder() Authoritative Recomputation
    Server->>DB: Atomic Reservation: Lock Variants & Check Slot Limits (<30/slot)
    Server->>DB: Insert Order (PENDING) & Payment (PENDING)
    Server->>RZP: Create Gateway Order (Amount in Paise)
    RZP-->>Server: Return rzp_order_id
    Server-->>Customer: Return { orderId, rzp_order_id, keyId }

    Customer->>RZP: Completes Payment (UPI / Card / NetBanking)
    RZP-->>Customer: Return payment_id & HMAC signature
    Customer->>Server: POST /api/razorpay/verify-payment { orderId, payment_id, sig }
    Server->>Server: Constant-Time HMAC-SHA256 Verification
    Server->>DB: Transaction: Update Order (CONFIRMED) & Payment (PAID)
    Server-->>Customer: 200 OK: Order Confirmed
    Server--)Customer: Non-Blocking Background Email Confirmation
```

#### Path B: Cash on Delivery (COD) Flow
1. **Threshold Validation**: Server verifies `subtotal >= ₹1,000`. If below ₹1,000, rejects checkout with `COD_THRESHOLD_NOT_MET`.
2. **Order Placement**: Order created in `CONFIRMED` status with `paymentStatus = "PENDING"`.
3. **Delivery OTP**: 4-digit verification OTP generated and dispatched to customer's email.

---

### 2.5 Workflow 5: Kitchen Preparation & Order Dispatch
```mermaid
stateDiagram-v2
    [*] --> CONFIRMED: Payment Verified / COD Validated
    CONFIRMED --> PREPARING: Kitchen Accepts Ticket
    PREPARING --> PACKED: Cake Baked, Decorated & Boxed
    PACKED --> OUT_FOR_DELIVERY: Assigned to Rider & Dispatched
    OUT_FOR_DELIVERY --> DELIVERED: Recipient Hands Over OTP
    OUT_FOR_DELIVERY --> CANCELLED: Delivery Attempt Failed
```

1. **Kitchen Dashboard**: Orders scheduled for today's delivery slots appear in the kitchen fulfillment queue.
2. **Baking & Customization**: Line items specify custom messages, flavor, and dietary status (`hasEgglessItems`).
3. **Packaging & Temperature Control**: Cakes boxed with insulated support and assigned order tracking tags.
4. **Rider Handover**: Order assigned to a delivery partner (`assignedAt: NOW()`). Status transitions to `OUT_FOR_DELIVERY`.

---

### 2.6 Workflow 6: Delivery Handover & 4-Digit OTP Verification
```mermaid
sequenceDiagram
    autonumber
    actor Customer
    actor Rider
    participant API as /api/delivery/orders/[id]/deliver
    participant DB as PostgreSQL

    Rider->>Customer: Arrives at delivery address
    Customer-->>Rider: Provides 4-digit Delivery OTP (e.g. "4829")
    Rider->>API: POST /deliver { otp: "4829", partnerName, partnerPhone }
    
    API->>DB: Fetch order & assert delivery_otp === "4829"
    alt OTP Invalid
        API-->>Rider: 400 Bad Request: "Invalid Delivery OTP"
    else OTP Verified
        API->>DB: BEGIN TRANSACTION
        API->>DB: UPDATE orders SET status = 'DELIVERED', delivered_at = NOW(), delivery_otp_verified = true
        opt Order was Cash on Delivery (COD)
            API->>DB: UPDATE payments SET payment_status = 'PAID', paid_at = NOW()
        end
        API->>DB: COMMIT TRANSACTION
        API-->>Rider: 200 OK: "Order confirmed as DELIVERED!"
        API--)Customer: Non-Blocking Delivery Confirmation & Receipt Email
    end
```

---

### 2.7 Workflow 7: Order Cancellation & Automated Refund Pipeline
```mermaid
sequenceDiagram
    autonumber
    actor Admin
    participant API as /api/admin/orders/cancel
    participant DB as PostgreSQL
    participant RZP as Razorpay Refund API

    Admin->>API: POST /api/admin/orders/cancel { orderId, reason }
    API->>DB: Fetch Order & Payment Record
    
    alt Payment Method is COD
        API->>DB: UPDATE orders SET status = 'CANCELLED'
        API->>DB: UPDATE payments SET payment_status = 'CANCELLED'
        API-->>Admin: 200 OK: "COD Order cancelled (Zero refund required)"
    else Payment was Paid Online via Razorpay
        API->>RZP: POST /v1/payments/{payment_id}/refund { amount, speed: "optimum" }
        RZP-->>API: 200 OK: Refund Processed (id: "rfnd_XYZ123")
        API->>DB: UPDATE orders SET status = 'CANCELLED'
        API->>DB: UPDATE payments SET payment_status = 'REFUNDED', refund_id = 'rfnd_XYZ123'
        API-->>Admin: 200 OK: "Order cancelled & refund of ₹X processed"
        API--)Customer: Cancellation & Refund Notice Email
    end
```
