# Database Architecture & Relational Schema Specification

## 1. Architectural Strategy & Design Principles

### 1.1 Relational Engine & Precision
* **RDBMS**: PostgreSQL 15+ (Engineered for Neon Serverless / AWS RDS / Supabase).
* **ORM**: Prisma ORM with connection pooling.
* **Monetary Representation**:
  - In PostgreSQL / Prisma: `Decimal(10, 2)` mapped to SQL `DECIMAL(10, 2)`.
  - In Payment Gateways / APIs: Integer minor units (`paise`, where `₹1.00 = 100 paise`).
  - **Zero Floating-Point Drift**: All currency mathematics in Node.js are rounded to 2 decimal places using `Math.round(val * 100) / 100` before committing to the database.

### 1.2 Performance & Scale Indexing Strategy
* **High-Frequency Read Paths**:
  - `products.isActive`: Filter active catalog items.
  - `products.categoryId`: Filter by category.
  - `products.slug`: Direct product lookup.
  - `orders.orderNumber`: Unique alphanumeric lookup (`ORD-YYYYMMDD-XXXX`).
  - `orders.status`: Admin dashboard status filtering.
  - `orders.deliveryDate`: Logistics routing and daily delivery schedules.
* **Write & Integrity Guarantees**:
  - Unique constraints on `product_code`, `slug`, `users.email`, and `payments.razorpay_order_id`.
  - Foreign key cascade deletion on child items (`order_items` onDelete: Cascade, `product_variants` onDelete: Cascade).

---

## 2. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    USERS ||--o{ ORDERS : places
    USERS ||--o{ AUDIT_LOGS : records
    USERS ||--o{ CUSTOM_CAKE_REQUESTS : submits
    
    CATEGORIES ||--o{ PRODUCTS : contains
    
    PRODUCTS ||--o{ PRODUCT_VARIANTS : offers
    PRODUCTS ||--o{ PRODUCT_OFFERS : has_promos
    PRODUCTS ||--o{ ORDER_ITEMS : snapshotted_in
    
    PRODUCT_VARIANTS ||--o{ ORDER_ITEMS : referenced_in
    PRODUCT_VARIANTS ||--o{ PRODUCT_OFFERS : "buy variant"
    PRODUCT_VARIANTS ||--o{ PRODUCT_OFFERS : "free variant"
    
    ORDERS ||--|{ ORDER_ITEMS : contains
    ORDERS ||--o| PAYMENTS : settled_by

    USERS {
        bigint id PK
        varchar email UK
        varchar password_hash
        varchar full_name
        varchar phone
        enum role
        boolean is_active
        timestamp created_at
        timestamp updated_at
    }

    CATEGORIES {
        bigint id PK
        varchar name UK
        varchar slug UK
        text description
        varchar image_name
        timestamp created_at
        timestamp updated_at
    }

    PRODUCTS {
        bigint id PK
        bigint category_id FK
        varchar product_code UK
        varchar name
        varchar slug UK
        text description
        varchar image_name
        varchar badge
        decimal rating
        int review_count
        boolean is_active
        boolean eggless_available
        enum product_type
        timestamp created_at
        timestamp updated_at
    }

    PRODUCT_VARIANTS {
        bigint id PK
        bigint product_id FK
        varchar name
        decimal weight_value
        varchar weight_unit
        decimal price
        boolean is_eggless
        varchar serves
        varchar offer
        boolean is_available
        timestamp created_at
        timestamp updated_at
    }

    PRODUCT_OFFERS {
        bigint id PK
        bigint product_id FK
        bigint buy_variant_id FK
        bigint free_variant_id FK
        int buy_quantity
        int free_quantity
        boolean is_active
        timestamp created_at
        timestamp updated_at
    }

    ORDERS {
        bigint id PK
        varchar order_number UK
        bigint user_id FK
        varchar customer_name
        varchar customer_email
        varchar customer_phone
        text street_address
        varchar city
        varchar pincode
        varchar state
        timestamp delivery_date
        varchar delivery_time_slot
        text delivery_notes
        boolean has_eggless_items
        decimal subtotal
        decimal sgst
        decimal cgst
        decimal tax_amount
        decimal delivery_fee
        decimal discount_amount
        decimal total_amount
        enum status
        varchar delivery_otp
        boolean delivery_otp_verified
        varchar delivery_partner_name
        varchar delivery_partner_phone
        text cancellation_reason
        timestamp cancelled_at
        timestamp delivered_at
        timestamp assigned_at
        timestamp created_at
        timestamp updated_at
    }

    ORDER_ITEMS {
        bigint id PK
        bigint order_id FK
        bigint product_id FK
        bigint variant_id FK
        varchar product_code
        varchar product_name
        varchar variant_name
        boolean is_eggless
        int quantity
        decimal unit_price
        decimal line_total
        varchar cake_message
        varchar offer
        timestamp created_at
    }

    PAYMENTS {
        bigint id PK
        bigint order_id FK,UK
        enum payment_method
        enum payment_status
        varchar currency
        decimal amount
        varchar razorpay_order_id UK
        varchar razorpay_payment_id UK
        text razorpay_signature
        varchar refund_id
        decimal refund_amount
        text failure_reason
        timestamp paid_at
        timestamp refunded_at
        timestamp created_at
        timestamp updated_at
    }

    AUDIT_LOGS {
        bigint id PK
        bigint user_id FK
        varchar action
        text details
        varchar ip_address
        timestamp created_at
    }

    CUSTOM_CAKE_REQUESTS {
        bigint id PK
        bigint user_id FK
        varchar customer_name
        varchar customer_phone
        varchar customer_email
        enum custom_type
        varchar flavor_preference
        boolean is_eggless
        varchar tier_or_weight
        text description
        varchar reference_image_url
        varchar reference_video_url
        varchar cake_message
        timestamp requested_date
        varchar requested_time_slot
        varchar status
        decimal quoted_price
        text admin_notes
        timestamp created_at
        timestamp updated_at
    }
```

---

## 3. Normalized Table Definitions

### 3.1 `users`
Represents system actors (Customers, Staff, Delivery Riders, Admins, Superadmins).
* `id` (`BIGINT`, PK, Auto-increment)
* `email` (`VARCHAR(150)`, Unique, Not Null)
* `password_hash` (`VARCHAR(255)`, Nullable for guest accounts)
* `full_name` (`VARCHAR(120)`, Not Null)
* `phone` (`VARCHAR(20)`, Nullable)
* `role` (`ENUM(Role)`, Default: `CUSTOMER`, Not Null)
* `is_active` (`BOOLEAN`, Default: `true`, Not Null)
* `created_at` (`TIMESTAMP`, Default: `NOW()`, Not Null)
* `updated_at` (`TIMESTAMP`, Auto-update, Not Null)

### 3.2 `categories`
Hierarchical catalog classifications (e.g., Signature Cakes, Bento Cakes, Gourmet Pastries).
* `id` (`BIGINT`, PK, Auto-increment)
* `name` (`VARCHAR(100)`, Unique, Not Null)
* `slug` (`VARCHAR(120)`, Unique, Not Null)
* `description` (`TEXT`, Nullable)
* `image_name` (`VARCHAR(255)`, Nullable)
* `created_at` (`TIMESTAMP`, Default: `NOW()`, Not Null)
* `updated_at` (`TIMESTAMP`, Auto-update, Not Null)

### 3.3 `products`
The core catalog item definition.
* `id` (`BIGINT`, PK, Auto-increment)
* `category_id` (`BIGINT`, FK -> `categories.id`, Not Null)
* `product_code` (`VARCHAR(100)`, Unique, Not Null)
* `name` (`VARCHAR(255)`, Not Null)
* `slug` (`VARCHAR(255)`, Unique, Not Null)
* `description` (`TEXT`, Nullable)
* `image_name` (`VARCHAR(500)`, Nullable)
* `badge` (`VARCHAR(100)`, Nullable)
* `rating` (`DECIMAL(3, 2)`, Default: `5.00`, Not Null)
* `review_count` (`INT`, Default: `0`, Not Null)
* `is_active` (`BOOLEAN`, Default: `true`, Not Null)
* `eggless_available` (`BOOLEAN`, Default: `true`, Nullable)
* `product_type` (`ENUM(ProductType)`, Not Null: `CAKE` | `SNACK`)
* `created_at` (`TIMESTAMP`, Default: `NOW()`, Not Null)
* `updated_at` (`TIMESTAMP`, Auto-update, Not Null)

### 3.4 `product_variants`
Size, weight, price, and dietary attributes for each product.
* `id` (`BIGINT`, PK, Auto-increment)
* `product_id` (`BIGINT`, FK -> `products.id`, OnDelete: Cascade, Not Null)
* `name` (`VARCHAR(50)`, Not Null, e.g. "0.5kg", "1kg", "Standard")
* `weight_value` (`DECIMAL(8, 3)`, Nullable, e.g. `1.000`)
* `weight_unit` (`VARCHAR(10)`, Nullable, e.g. "kg", "pcs")
* `price` (`DECIMAL(10, 2)`, Not Null)
* `is_eggless` (`BOOLEAN`, Default: `true`, Not Null)
* `serves` (`VARCHAR(50)`, Nullable, e.g. "6-8 slices")
* `offer` (`VARCHAR(255)`, Nullable)
* `is_available` (`BOOLEAN`, Default: `true`, Not Null)
* `created_at` (`TIMESTAMP`, Default: `NOW()`, Not Null)
* `updated_at` (`TIMESTAMP`, Auto-update, Not Null)
* **Unique Composite**: `@@unique([product_id, name, is_eggless])`

### 3.5 `product_offers`
Promotional variant bundling (e.g. Buy 1kg, get 0.5kg free).
* `id` (`BIGINT`, PK, Auto-increment)
* `product_id` (`BIGINT`, FK -> `products.id`, OnDelete: Cascade, Not Null)
* `buy_variant_id` (`BIGINT`, FK -> `product_variants.id`, Not Null)
* `free_variant_id` (`BIGINT`, FK -> `product_variants.id`, Not Null)
* `buy_quantity` (`INT`, Default: `1`, Not Null)
* `free_quantity` (`INT`, Default: `1`, Not Null)
* `is_active` (`BOOLEAN`, Default: `true`, Not Null)
* `created_at` (`TIMESTAMP`, Default: `NOW()`, Not Null)
* `updated_at` (`TIMESTAMP`, Auto-update, Not Null)

### 3.6 `orders`
Authoritative order record containing snapshot customer details, tax computation, delivery schedule, and verification OTP.
* `id` (`BIGINT`, PK, Auto-increment)
* `order_number` (`VARCHAR(50)`, Unique, Not Null)
* `user_id` (`BIGINT`, FK -> `users.id`, Nullable for guest checkouts)
* `customer_name` (`VARCHAR(120)`, Not Null)
* `customer_email` (`VARCHAR(150)`, Not Null)
* `customer_phone` (`VARCHAR(20)`, Not Null)
* `street_address` (`TEXT`, Not Null)
* `city` (`VARCHAR(80)`, Not Null)
* `pincode` (`VARCHAR(10)`, Not Null)
* `state` (`VARCHAR(80)`, Default: "Tamil Nadu", Not Null)
* `delivery_date` (`TIMESTAMP`, Not Null)
* `delivery_time_slot` (`VARCHAR(50)`, Not Null)
* `delivery_notes` (`TEXT`, Nullable)
* `has_eggless_items` (`BOOLEAN`, Default: `false`, Not Null)
* `subtotal` (`DECIMAL(10, 2)`, Not Null)
* `sgst` (`DECIMAL(10, 2)`, Not Null)
* `cgst` (`DECIMAL(10, 2)`, Not Null)
* `tax_amount` (`DECIMAL(10, 2)`, Not Null)
* `delivery_fee` (`DECIMAL(10, 2)`, Default: `0.00`, Not Null)
* `discount_amount` (`DECIMAL(10, 2)`, Default: `0.00`, Not Null)
* `total_amount` (`DECIMAL(10, 2)`, Not Null)
* `status` (`ENUM(OrderStatus)`, Default: `PENDING`, Not Null)
* `delivery_otp` (`VARCHAR(10)`, Nullable)
* `delivery_otp_verified` (`BOOLEAN`, Default: `false`, Not Null)
* `delivery_partner_name` (`VARCHAR(120)`, Nullable)
* `delivery_partner_phone` (`VARCHAR(20)`, Nullable)
* `cancellation_reason` (`TEXT`, Nullable)
* `cancelled_at` (`TIMESTAMP`, Nullable)
* `delivered_at` (`TIMESTAMP`, Nullable)
* `assigned_at` (`TIMESTAMP`, Nullable)
* `created_at` (`TIMESTAMP`, Default: `NOW()`, Not Null)
* `updated_at` (`TIMESTAMP`, Auto-update, Not Null)

### 3.7 `order_items`
Immutable historical line item snapshot. Captures prices and custom messages at time of purchase.
* `id` (`BIGINT`, PK, Auto-increment)
* `order_id` (`BIGINT`, FK -> `orders.id`, OnDelete: Cascade, Not Null)
* `product_id` (`BIGINT`, FK -> `products.id`, Not Null)
* `variant_id` (`BIGINT`, FK -> `product_variants.id`, Nullable)
* `product_code` (`VARCHAR(100)`, Not Null)
* `product_name` (`VARCHAR(255)`, Not Null)
* `variant_name` (`VARCHAR(100)`, Not Null)
* `is_eggless` (`BOOLEAN`, Default: `false`, Not Null)
* `quantity` (`INT`, Default: `1`, Not Null)
* `unit_price` (`DECIMAL(10, 2)`, Not Null)
* `line_total` (`DECIMAL(10, 2)`, Not Null)
* `cake_message` (`VARCHAR(150)`, Nullable)
* `offer` (`VARCHAR(150)`, Nullable)
* `created_at` (`TIMESTAMP`, Default: `NOW()`, Not Null)

### 3.8 `payments`
Lifecycle tracking for financial transactions and gateway references.
* `id` (`BIGINT`, PK, Auto-increment)
* `order_id` (`BIGINT`, FK -> `orders.id`, Unique, OnDelete: Cascade, Not Null)
* `payment_method` (`ENUM(PaymentMethod)`, Default: `RAZORPAY`, Not Null)
* `payment_status` (`ENUM(PaymentStatus)`, Default: `PENDING`, Not Null)
* `currency` (`VARCHAR(10)`, Default: "INR", Not Null)
* `amount` (`DECIMAL(10, 2)`, Not Null)
* `razorpay_order_id` (`VARCHAR(100)`, Unique, Nullable)
* `razorpay_payment_id` (`VARCHAR(100)`, Unique, Nullable)
* `razorpay_signature` (`TEXT`, Nullable)
* `refund_id` (`VARCHAR(100)`, Nullable)
* `refund_amount` (`DECIMAL(10, 2)`, Nullable)
* `failure_reason` (`TEXT`, Nullable)
* `paid_at` (`TIMESTAMP`, Nullable)
* `refunded_at` (`TIMESTAMP`, Nullable)
* `created_at` (`TIMESTAMP`, Default: `NOW()`, Not Null)
* `updated_at` (`TIMESTAMP`, Auto-update, Not Null)

---

## 4. Enumeration Types (PostgreSQL Enums)

```prisma
enum Role {
  SUPERADMIN
  ADMIN
  STAFF
  CUSTOMER
  RIDER
}

enum ProductType {
  CAKE
  SNACK
}

enum OrderStatus {
  PENDING
  CONFIRMED
  PREPARING
  OUT_FOR_DELIVERY
  DELIVERED
  CANCELLED
  REFUNDED
}

enum PaymentStatus {
  PENDING
  INITIATED
  PAID
  PAYMENT_FAILED
  REFUNDED
}

enum PaymentMethod {
  RAZORPAY
  COD
  UPI
  CARD
  NET_BANKING
}

enum CustomCakeType {
  CUSTOMIZED
  WEDDING
  BENTO
  FIRST_BIRTHDAY
  DREAM_CAKE
}
```

---

## 5. Transactional Integrity & Concurrency Boundaries

To eliminate race conditions and orphaned data, the following transactions must execute atomically inside `prisma.$transaction`:

### 5.1 Order Checkout Transaction
```typescript
await prisma.$transaction(async (tx) => {
  // 1. Upsert customer user record
  const user = await tx.user.upsert({ ... });
  
  // 2. Insert order record with calculated totals
  const order = await tx.order.create({ ... });
  
  // 3. Batch insert snapshot order items
  await tx.orderItem.createMany({ ... });
  
  // 4. Create initial payment record
  await tx.payment.create({ ... });
  
  return order;
});
```

### 5.2 Payment Verification & Confirmation Transaction
```typescript
await prisma.$transaction(async (tx) => {
  // 1. Verify and update payment
  await tx.payment.update({
    where: { razorpayOrderId },
    data: { paymentStatus: "PAID", razorpayPaymentId, paidAt: new Date() },
  });
  
  // 2. Transition order to CONFIRMED
  await tx.order.update({
    where: { id: orderId },
    data: { status: "CONFIRMED" },
  });
});
```

### 5.3 Cancellation & Refund Transaction
```typescript
await prisma.$transaction(async (tx) => {
  await tx.payment.update({
    where: { orderId },
    data: { paymentStatus: "REFUNDED", refundId, refundedAt: new Date() },
  });
  await tx.order.update({
    where: { id: orderId },
    data: { status: "CANCELLED", cancelledAt: new Date(), cancellationReason: reason },
  });
});
```
