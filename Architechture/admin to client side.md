# Admin-to-Client Synchronization Pipeline

## 1. Architectural Overview & The Consistency Model

In high-velocity cake commerce, administrative actions directly impact customer checkout integrity. When an administrator updates a variant price, pauses sales of an out-of-stock cake, or sets a holiday delivery blackout, that state must propagate immediately to active storefront shoppers without stale cache delays or split-brain inconsistencies.

This document outlines the end-to-end synchronization pipeline that links administrative mutations in PostgreSQL to client-side browsers and mobile applications.

```mermaid
flowchart LR
    subgraph AdminLayer[Admin Portal]
        AdminUI[Admin Dashboard]
        AdminAPI[/api/admin/products/]
    end

    subgraph DataPlane[Data & Caching Plane]
        LiveDB[(PostgreSQL Primary DB)]
        ServerCache[In-Memory Catalog Cache\n60s TTL + Direct Purge]
    end

    subgraph ClientLayer[Storefront & Checkout]
        PublicAPI[/api/products & /api/pricing/]
        ClientStore[Client Browser / SWR / LocalStorage]
        OrderEngine[Authoritative Checkout Engine]
    end

    AdminUI -->|1. Submit Mutation| AdminAPI
    AdminAPI -->|2. ACID Write| LiveDB
    AdminAPI -->|3. Trigger Invalidation| ServerCache
    PublicAPI -->|4. Read Fresh Data| ServerCache
    ServerCache -.->|Fallback / Miss| LiveDB
    ClientStore -->|5. SWR Revalidate| PublicAPI
    ClientStore -->|6. Place Order| OrderEngine
    OrderEngine -->|7. Pessimistic Lock & Verify| LiveDB
```

---

## 2. Synchronization Mechanisms

### 2.1 The Two-Tier Catalog Cache Pipeline
To guarantee low latency for catalog browsing while preserving instant consistency for checkout:

1. **Tier 1: Read-Optimized Server Cache**:
   - Stores catalog snapshots in an in-memory cache with a 60-second Time-To-Live (TTL).
   - Serves high-throughput storefront traffic without hammering the database connection pool.
2. **Tier 2: Event-Driven Instant Invalidation**:
   - The exact millisecond an admin executes a catalog mutation (Price change, Variant addition, Pause Sales), `invalidateProductCache()` is triggered.
   - Clears the in-memory cache instantly across all active Next.js server processes.
   - The very next storefront visitor receives fresh data queried directly from PostgreSQL.

### 2.2 Dual Verification Pattern (Client Display vs Authoritative Checkout)
- **Client Side (Optimistic Display)**:
  - Uses SWR / React Query to keep catalog prices fresh in the browser.
  - If a price changed while an item was sitting in a user's cart, the client UI visually highlights the updated price.
- **Server Side (Absolute Enforcement)**:
  - During `/api/orders/place` or `/api/razorpay/create-order`, the pricing engine **never trusts prices supplied in the client payload**.
  - The server queries `getAuthoritativeProduct(productId)` directly from PostgreSQL. If the price differs, the checkout rejects or recalculates transparently.

---

## 3. Propagation Scenarios & Lifecycles

### 3.1 Scenario A: Product Price or Variant Modification

```mermaid
sequenceDiagram
    autonumber
    actor Admin
    participant AdminAPI as /api/admin/products/:id
    participant DB as PostgreSQL
    participant Cache as In-Memory Cache
    actor Customer
    participant ClientAPI as /api/orders/place

    Admin->>AdminAPI: Update Variant (1kg Truffle: ₹900 -> ₹1,050)
    AdminAPI->>DB: UPDATE product_variants SET price_inr = 1050.00
    AdminAPI->>Cache: invalidateProductCache()
    AdminAPI-->>Admin: 200 OK (Product Updated)
    
    Customer->>ClientAPI: Submits Order with Stale Cart (₹900)
    ClientAPI->>DB: SELECT * FROM product_variants WHERE id = $1
    Note over ClientAPI,DB: DB returns ₹1,050.00 authoritative price
    ClientAPI-->>Customer: 409 Conflict { code: "PRICE_MISMATCH", updatedPrice: 1050.00 }
    Note over Customer: Cart auto-refreshes to reflect ₹1,050.00
```

### 3.2 Scenario B: "Pause Sales" Instant Kill-Switch
When kitchen ingredients run out or baking capacity is saturated:

1. **Admin Action**:
   - Admin flips the "Available" switch to `false` for "Mango Mousse Cake".
   - `PUT /api/admin/products/{id}` executes `UPDATE products SET is_available = false`.
   - `invalidateProductCache()` executes.
2. **Storefront Propagation**:
   - The product card instantly shows a "Sold Out" overlay.
   - The "Add to Cart" button is disabled.
3. **In-Flight Checkout Interception**:
   - If a customer already had the item in their cart and clicks "Proceed to Payment":
   - The atomic checkout transaction runs:
     ```sql
     SELECT is_available FROM product_variants WHERE id = $1 FOR UPDATE;
     ```
   - Detects `is_available = false` and aborts the transaction.
   - Response:
     ```json
     {
       "success": false,
       "error": "VARIANT_UNAVAILABLE",
       "message": "Mango Mousse Cake has just been paused by the bakery and cannot be ordered."
     }
     ```

### 3.3 Scenario C: Kitchen Order Status Progression & Doorstep Delivery

```mermaid
sequenceDiagram
    autonumber
    actor Kitchen as Kitchen Staff
    participant AdminAPI as /api/admin/orders/:id/status
    participant DB as PostgreSQL
    participant Notif as SMS / WhatsApp Gateway
    actor Customer as Customer Tracking UI

    Kitchen->>AdminAPI: Sets status = OUT_FOR_DELIVERY
    AdminAPI->>DB: UPDATE orders SET status = 'OUT_FOR_DELIVERY', delivery_otp = '5912'
    AdminAPI->>Notif: Trigger SMS: "Your cake is out for delivery! OTP: 5912"
    AdminAPI-->>Kitchen: 200 OK
    
    Customer->>DB: Polling /orders/{orderNumber}/status
    DB-->>Customer: Returns { status: "OUT_FOR_DELIVERY" }
    Note over Customer: UI animates truck to "Out for Delivery"
    Notif-->>Customer: SMS received with 4-Digit OTP
```

### 3.4 Scenario D: Custom Cake Studio Inquiry to Quote Conversion

```mermaid
sequenceDiagram
    autonumber
    actor Customer
    participant PublicAPI as /api/custom-cakes
    participant DB as PostgreSQL
    actor Admin
    participant AdminAPI as /api/admin/custom-cakes/:id/quote
    participant Notif as Email / WhatsApp Gateway

    Customer->>PublicAPI: Submits 3-Tier Wedding Cake Brief + Reference Image
    PublicAPI->>DB: INSERT INTO custom_cake_requests (status = 'SUBMITTED')
    PublicAPI-->>Customer: Inquiry #CC-901 Received
    
    Admin->>DB: Views inquiry & inspects reference photo
    Admin->>AdminAPI: Submits Quote: ₹4,500.00 + Notes ("Includes edible gold foil")
    AdminAPI->>DB: UPDATE custom_cake_requests SET estimated_quote = 4500.00, status = 'QUOTED'
    AdminAPI->>Notif: Dispatches Quote Link to Customer
    Notif-->>Customer: "Your cake quote is ready! View & confirm order: /custom-cake/quote/CC-901"
    
    Customer->>DB: Opens link, clicks "Accept & Pay"
    DB-->>Customer: Seamlessly converts to Checkout with authoritative ₹4,500.00 total
```

---

## 4. Edge Cases & Resilience Safeguards

### 4.1 Race Condition: Slot Capacity Exhaustion
- **Scenario**: Two customers have the "10:00 AM - 01:00 PM" slot selected on Mother's Day when only 1 slot remains.
- **Resolution**:
  - The database checkout uses pessimistic locking (`FOR UPDATE`) on the `delivery_slots` row.
  - The first transaction increments `reserved_count` from 29 to 30.
  - The second transaction detects `reserved_count >= capacity_limit` (30 >= 30) and throws `SLOT_CAPACITY_EXCEEDED`.
  - The second user receives an immediate notification: *"This delivery window was just booked to capacity. Please choose another slot."*

### 4.2 Stale Cart Handling
- If a customer leaves items in their cart for several days:
  - On page load, client runs `/api/cart/validate` against the active catalog.
  - Discontinued variants or changed prices trigger non-blocking banner notifications informing the customer of catalog adjustments before checkout.
