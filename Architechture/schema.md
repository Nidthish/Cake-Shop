# Database Schema & Relational Architecture

## 1. Overview & Data Integrity Strategy

This database architecture is engineered for a high-concurrency, artisanal cake and confection commerce platform. It guarantees:
1. **Financial Precision**: All monetary values are maintained as exact `DECIMAL(10, 2)` or integer representations (paise), eliminating floating-point rounding errors.
2. **Snapshot Integrity**: Order items permanently snapshot the product title, variant label, price, and custom cake inscription at checkout to preserve accounting accuracy despite future catalog updates.
3. **Pessimistic Concurrency**: Row-level locking primitives on `product_variants` and capacity checks on `delivery_slots` prevent holiday overselling.
4. **Auditability**: Dedicated audit tables track inventory changes, price adjustments, and administrative state transitions.

---

## 2. Mermaid Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    USERS ||--o{ ADDRESSES : "has many"
    USERS ||--o{ ORDERS : "places"
    USERS ||--o{ AUDIT_LOGS : "triggers"
    CATEGORIES ||--o{ PRODUCTS : "contains"
    PRODUCTS ||--o{ PRODUCT_VARIANTS : "defines"
    PRODUCTS ||--o{ PRODUCT_OFFERS : "has"
    PRODUCTS ||--o{ ORDER_ITEMS : "referenced by"
    ORDERS ||--|{ ORDER_ITEMS : "contains"
    ORDERS ||--|| PAYMENTS : "billed via"
    DELIVERY_SLOTS ||--o{ ORDERS : "fulfills"
    USERS ||--o{ ORDERS : "delivers as rider"

    USERS {
        uuid id PK
        string email UK
        string phone
        string full_name
        enum role
        timestamp created_at
        timestamp updated_at
    }

    CATEGORIES {
        uuid id PK
        string slug UK
        string name
        string description
        string image_url
        int sort_order
        boolean is_active
        timestamp created_at
    }

    PRODUCTS {
        uuid id PK
        string slug UK
        uuid category_id FK
        string title
        string description
        decimal base_price
        boolean is_eggless
        boolean has_eggless_option
        int prep_time_hours
        boolean is_available
        timestamp created_at
        timestamp updated_at
    }

    PRODUCT_VARIANTS {
        uuid id PK
        uuid product_id FK
        string weight_label
        int weight_grams
        decimal price_inr
        boolean is_eggless
        boolean is_available
        string sku UK
    }

    PRODUCT_OFFERS {
        uuid id PK
        uuid product_id FK
        decimal discount_percentage
        timestamp start_date
        timestamp end_date
        boolean is_active
    }

    DELIVERY_SLOTS {
        uuid id PK
        date slot_date
        string time_window
        int capacity_limit
        int reserved_count
        boolean is_active
    }

    ORDERS {
        uuid id PK
        string order_number UK
        uuid user_id FK
        uuid delivery_slot_id FK
        uuid assigned_rider_id FK
        enum status
        decimal subtotal
        decimal tax_amount
        decimal delivery_fee
        decimal discount_amount
        decimal total_amount
        enum payment_method
        enum payment_status
        date delivery_date
        string delivery_time_window
        string customer_name
        string customer_email
        string customer_phone
        jsonb delivery_address
        string custom_message
        string delivery_otp
        string cancellation_reason
        timestamp created_at
        timestamp updated_at
    }

    ORDER_ITEMS {
        uuid id PK
        uuid order_id FK
        uuid product_id FK
        uuid variant_id FK
        string product_title
        string variant_label
        decimal unit_price
        int quantity
        decimal subtotal
        boolean is_eggless
        string custom_message
    }

    PAYMENTS {
        uuid id PK
        uuid order_id FK, UK
        string razorpay_order_id UK
        string razorpay_payment_id UK
        string razorpay_signature
        enum payment_method
        enum payment_status
        decimal amount
        string currency
        string failure_reason
        string refund_id UK
        string refund_status
        decimal refund_amount
        timestamp created_at
        timestamp updated_at
    }

    CUSTOM_CAKE_REQUESTS {
        uuid id PK
        string customer_name
        string customer_email
        string customer_phone
        date event_date
        int guest_count
        string flavor_preference
        string reference_image_url
        text design_description
        decimal estimated_quote
        enum status
        text admin_notes
        timestamp created_at
        timestamp updated_at
    }

    AUDIT_LOGS {
        uuid id PK
        uuid actor_id FK
        string actor_role
        string action
        string entity_type
        string entity_id
        jsonb old_values
        jsonb new_values
        string ip_address
        timestamp created_at
    }
```

---

## 3. Enumerated Types (Enums)

```sql
CREATE TYPE user_role AS ENUM (
    'CUSTOMER',
    'RIDER',
    'STAFF',
    'ADMIN',
    'SUPERADMIN'
);

CREATE TYPE order_status AS ENUM (
    'PENDING',
    'CONFIRMED',
    'BAKING',
    'READY_FOR_PICKUP',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'CANCELLED',
    'REFUNDED'
);

CREATE TYPE payment_status AS ENUM (
    'PENDING',
    'AUTHORIZED',
    'CAPTURED',
    'FAILED',
    'REFUND_PENDING',
    'REFUNDED'
);

CREATE TYPE payment_method AS ENUM (
    'ONLINE',       -- Razorpay UPI, Net Banking, Cards
    'COD'           -- Cash on Delivery (subtotal <= ₹1,000 threshold)
);

CREATE TYPE custom_cake_status AS ENUM (
    'SUBMITTED',
    'UNDER_REVIEW',
    'QUOTED',
    'APPROVED',
    'REJECTED',
    'CONVERTED_TO_ORDER'
);
```

---

## 4. Table Definitions & Constraints

### 4.1 `users`
Represents customers, administrators, fulfillment staff, and delivery riders.
```sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    role user_role NOT NULL DEFAULT 'CUSTOMER',
    password_hash VARCHAR(255),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_users_email UNIQUE (email),
    CONSTRAINT chk_users_phone CHECK (phone ~ '^\+?[0-9]{10,15}$')
);

CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_phone ON users(phone);
```

### 4.2 `addresses`
Customer saved addresses for expedited checkout.
```sql
CREATE TABLE addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    address_line1 VARCHAR(255) NOT NULL,
    address_line2 VARCHAR(255),
    city VARCHAR(100) NOT NULL,
    state VARCHAR(100) NOT NULL,
    postal_code VARCHAR(10) NOT NULL,
    landmark VARCHAR(150),
    address_type VARCHAR(20) DEFAULT 'HOME', -- 'HOME', 'WORK', 'OTHER'
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_postal_code CHECK (postal_code ~ '^[0-9]{6}$')
);

CREATE INDEX idx_addresses_user_id ON addresses(user_id);
```

### 4.3 `categories`
Organizes artisanal bakery offerings (e.g., Signature Cakes, Cheesecakes, Cupcakes, Brownies).
```sql
CREATE TABLE categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(100) NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    image_url VARCHAR(500),
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_categories_slug UNIQUE (slug)
);

CREATE INDEX idx_categories_active_order ON categories(is_active, sort_order);
```

### 4.4 `products`
Catalog items representing cake recipes, confections, and baked goods.
```sql
CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(150) NOT NULL,
    category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    base_price DECIMAL(10, 2) NOT NULL,
    is_eggless BOOLEAN NOT NULL DEFAULT FALSE,
    has_eggless_option BOOLEAN NOT NULL DEFAULT TRUE,
    prep_time_hours INT NOT NULL DEFAULT 4,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    meta_title VARCHAR(255),
    meta_description VARCHAR(500),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_products_slug UNIQUE (slug),
    CONSTRAINT chk_products_base_price CHECK (base_price >= 0),
    CONSTRAINT chk_products_prep_time CHECK (prep_time_hours >= 0)
);

CREATE INDEX idx_products_category ON products(category_id);
CREATE INDEX idx_products_availability ON products(is_available);
```

### 4.5 `product_variants`
Weight and dietary specifications for a product (e.g., 0.5kg, 1kg, 2kg, Eggless).
```sql
CREATE TABLE product_variants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    weight_label VARCHAR(50) NOT NULL,   -- '500g', '1kg', '2kg'
    weight_grams INT NOT NULL,           -- 500, 1000, 2000
    price_inr DECIMAL(10, 2) NOT NULL,
    is_eggless BOOLEAN NOT NULL DEFAULT FALSE,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    sku VARCHAR(100) NOT NULL,

    CONSTRAINT uq_variants_sku UNIQUE (sku),
    CONSTRAINT chk_variants_price CHECK (price_inr > 0),
    CONSTRAINT chk_variants_weight CHECK (weight_grams > 0)
);

CREATE INDEX idx_product_variants_lookup ON product_variants(product_id, is_available);
```

### 4.6 `product_offers`
Dynamic time-bounded promotional discounts applied directly to items.
```sql
CREATE TABLE product_offers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    discount_percentage DECIMAL(5, 2) NOT NULL,
    start_date TIMESTAMP WITH TIME ZONE NOT NULL,
    end_date TIMESTAMP WITH TIME ZONE NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT chk_discount_range CHECK (discount_percentage > 0 AND discount_percentage <= 100),
    CONSTRAINT chk_valid_window CHECK (end_date > start_date)
);

CREATE INDEX idx_product_offers_active ON product_offers(product_id, is_active, start_date, end_date);
```

### 4.7 `delivery_slots`
Prevents kitchen and delivery fleet overbooking during high-demand dates.
```sql
CREATE TABLE delivery_slots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slot_date DATE NOT NULL,
    time_window VARCHAR(50) NOT NULL,    -- '10:00 AM - 01:00 PM', '02:00 PM - 06:00 PM', '06:00 PM - 09:00 PM'
    capacity_limit INT NOT NULL DEFAULT 30,
    reserved_count INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT uq_slot_date_window UNIQUE (slot_date, time_window),
    CONSTRAINT chk_capacity CHECK (reserved_count <= capacity_limit AND reserved_count >= 0)
);

CREATE INDEX idx_delivery_slots_date ON delivery_slots(slot_date, is_active);
```

### 4.8 `orders`
The authoritative order header record.
```sql
CREATE TABLE orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number VARCHAR(50) NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    delivery_slot_id UUID REFERENCES delivery_slots(id) ON DELETE RESTRICT,
    assigned_rider_id UUID REFERENCES users(id) ON DELETE SET NULL,
    status order_status NOT NULL DEFAULT 'PENDING',
    
    -- Financial Totals
    subtotal DECIMAL(10, 2) NOT NULL,
    tax_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,  -- 5% GST
    delivery_fee DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    discount_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    total_amount DECIMAL(10, 2) NOT NULL,
    
    payment_method payment_method NOT NULL,
    payment_status payment_status NOT NULL DEFAULT 'PENDING',
    
    delivery_date DATE NOT NULL,
    delivery_time_window VARCHAR(50) NOT NULL,
    
    -- Snapshot Recipient Info
    customer_name VARCHAR(150) NOT NULL,
    customer_email VARCHAR(255) NOT NULL,
    customer_phone VARCHAR(20) NOT NULL,
    delivery_address JSONB NOT NULL,
    
    custom_message VARCHAR(255),
    delivery_otp VARCHAR(6),
    cancellation_reason TEXT,
    
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_orders_order_number UNIQUE (order_number),
    CONSTRAINT chk_orders_subtotal CHECK (subtotal >= 0),
    CONSTRAINT chk_orders_total CHECK (total_amount >= 0)
);

CREATE INDEX idx_orders_user ON orders(user_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_date ON orders(delivery_date, status);
CREATE INDEX idx_orders_rider ON orders(assigned_rider_id, status);
```

### 4.9 `order_items`
Immutable line-item snapshot of products purchased.
```sql
CREATE TABLE order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
    product_title VARCHAR(200) NOT NULL,
    variant_label VARCHAR(50) NOT NULL,
    unit_price DECIMAL(10, 2) NOT NULL,
    quantity INT NOT NULL,
    subtotal DECIMAL(10, 2) NOT NULL,
    is_eggless BOOLEAN NOT NULL DEFAULT FALSE,
    custom_message VARCHAR(255),

    CONSTRAINT chk_order_items_qty CHECK (quantity > 0),
    CONSTRAINT chk_order_items_subtotal CHECK (subtotal >= 0)
);

CREATE INDEX idx_order_items_order ON order_items(order_id);
```

### 4.10 `payments`
Tracks gateway interactions, webhooks, and compensating refunds.
```sql
CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    razorpay_order_id VARCHAR(100),
    razorpay_payment_id VARCHAR(100),
    razorpay_signature VARCHAR(255),
    payment_method payment_method NOT NULL,
    payment_status payment_status NOT NULL DEFAULT 'PENDING',
    amount DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    failure_reason TEXT,
    
    -- Compensating Refund Fields
    refund_id VARCHAR(100),
    refund_status VARCHAR(50),
    refund_amount DECIMAL(10, 2),
    
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_payments_order UNIQUE (order_id),
    CONSTRAINT uq_payments_razorpay_order UNIQUE (razorpay_order_id),
    CONSTRAINT uq_payments_razorpay_payment UNIQUE (razorpay_payment_id),
    CONSTRAINT uq_payments_refund_id UNIQUE (refund_id)
);

CREATE INDEX idx_payments_status ON payments(payment_status);
```

### 4.11 `custom_cake_requests`
Inbound bespoke cake design inquiries with customer briefs.
```sql
CREATE TABLE custom_cake_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_name VARCHAR(150) NOT NULL,
    customer_email VARCHAR(255) NOT NULL,
    customer_phone VARCHAR(20) NOT NULL,
    event_date DATE NOT NULL,
    guest_count INT NOT NULL,
    flavor_preference VARCHAR(150) NOT NULL,
    reference_image_url VARCHAR(500),
    design_description TEXT NOT NULL,
    estimated_quote DECIMAL(10, 2),
    status custom_cake_status NOT NULL DEFAULT 'SUBMITTED',
    admin_notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_custom_cake_status ON custom_cake_requests(status, event_date);
```

### 4.12 `audit_logs`
Tamper-resistant audit trail for tracking administrative changes.
```sql
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_role VARCHAR(50) NOT NULL,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(100) NOT NULL,
    entity_id VARCHAR(100) NOT NULL,
    old_values JSONB,
    new_values JSONB,
    ip_address VARCHAR(50),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_actor ON audit_logs(actor_id);
```

---

## 5. Prisma Schema Equivalent

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

enum UserRole {
  CUSTOMER
  RIDER
  STAFF
  ADMIN
  SUPERADMIN
}

enum OrderStatus {
  PENDING
  CONFIRMED
  BAKING
  READY_FOR_PICKUP
  OUT_FOR_DELIVERY
  DELIVERED
  CANCELLED
  REFUNDED
}

enum PaymentStatus {
  PENDING
  AUTHORIZED
  CAPTURED
  FAILED
  REFUND_PENDING
  REFUNDED
}

enum PaymentMethod {
  ONLINE
  COD
}

enum CustomCakeStatus {
  SUBMITTED
  UNDER_REVIEW
  QUOTED
  APPROVED
  REJECTED
  CONVERTED_TO_ORDER
}

model User {
  id           String      @id @default(uuid())
  email        String      @unique
  phone        String
  fullName     String      @map("full_name")
  role         UserRole    @default(CUSTOMER)
  passwordHash String?     @map("password_hash")
  isActive     Boolean     @default(true) @map("is_active")
  createdAt    DateTime    @default(now()) @map("created_at")
  updatedAt    DateTime    @updatedAt @map("updated_at")

  addresses    Address[]
  orders       Order[]     @relation("CustomerOrders")
  riderOrders  Order[]     @relation("RiderOrders")
  auditLogs    AuditLog[]

  @@map("users")
}

model Address {
  id           String   @id @default(uuid())
  userId       String   @map("user_id")
  addressLine1 String   @map("address_line1")
  addressLine2 String?  @map("address_line2")
  city         String
  state        String
  postalCode   String   @map("postal_code")
  landmark     String?
  addressType  String   @default("HOME") @map("address_type")
  isDefault    Boolean  @default(false) @map("is_default")
  createdAt    DateTime @default(now()) @map("created_at")

  user         User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@map("addresses")
}

model Category {
  id          String    @id @default(uuid())
  slug        String    @unique
  name        String
  description String?
  imageUrl    String?   @map("image_url")
  sortOrder   Int       @default(0) @map("sort_order")
  isActive    Boolean   @default(true) @map("is_active")
  createdAt   DateTime  @default(now()) @map("created_at")

  products    Product[]

  @@map("categories")
}

model Product {
  id               String           @id @default(uuid())
  slug             String           @unique
  categoryId       String           @map("category_id")
  title            String
  description      String
  basePrice        Decimal          @map("base_price") @db.Decimal(10, 2)
  isEggless        Boolean          @default(false) @map("is_eggless")
  hasEgglessOption Boolean          @default(true) @map("has_eggless_option")
  prepTimeHours    Int              @default(4) @map("prep_time_hours")
  isAvailable      Boolean          @default(true) @map("is_available")
  metaTitle        String?          @map("meta_title")
  metaDescription  String?          @map("meta_description")
  createdAt        DateTime         @default(now()) @map("created_at")
  updatedAt        DateTime         @updatedAt @map("updated_at")

  category         Category         @relation(fields: [categoryId], references: [id], onDelete: Restrict)
  variants         ProductVariant[]
  offers           ProductOffer[]
  orderItems       OrderItem[]

  @@map("products")
}

model ProductVariant {
  id          String      @id @default(uuid())
  productId   String      @map("product_id")
  weightLabel String      @map("weight_label")
  weightGrams Int         @map("weight_grams")
  priceInr    Decimal     @map("price_inr") @db.Decimal(10, 2)
  isEggless   Boolean     @default(false) @map("is_eggless")
  isAvailable Boolean     @default(true) @map("is_available")
  sku         String      @unique

  product     Product     @relation(fields: [productId], references: [id], onDelete: Cascade)
  orderItems  OrderItem[]

  @@map("product_variants")
}

model ProductOffer {
  id                 String   @id @default(uuid())
  productId          String   @map("product_id")
  discountPercentage Decimal  @map("discount_percentage") @db.Decimal(5, 2)
  startDate          DateTime @map("start_date")
  endDate            DateTime @map("end_date")
  isActive           Boolean  @default(true) @map("is_active")

  product            Product  @relation(fields: [productId], references: [id], onDelete: Cascade)

  @@map("product_offers")
}

model DeliverySlot {
  id            String   @id @default(uuid())
  slotDate      DateTime @map("slot_date") @db.Date
  timeWindow    String   @map("time_window")
  capacityLimit Int      @default(30) @map("capacity_limit")
  reservedCount Int      @default(0) @map("reserved_count")
  isActive      Boolean  @default(true) @map("is_active")

  orders        Order[]

  @@unique([slotDate, timeWindow])
  @@map("delivery_slots")
}

model Order {
  id                 String        @id @default(uuid())
  orderNumber        String        @unique @map("order_number")
  userId             String        @map("user_id")
  deliverySlotId     String?       @map("delivery_slot_id")
  assignedRiderId    String?       @map("assigned_rider_id")
  status             OrderStatus   @default(PENDING)
  subtotal           Decimal       @db.Decimal(10, 2)
  taxAmount          Decimal       @default(0.00) @map("tax_amount") @db.Decimal(10, 2)
  deliveryFee        Decimal       @default(0.00) @map("delivery_fee") @db.Decimal(10, 2)
  discountAmount     Decimal       @default(0.00) @map("discount_amount") @db.Decimal(10, 2)
  totalAmount        Decimal       @map("total_amount") @db.Decimal(10, 2)
  paymentMethod      PaymentMethod @map("payment_method")
  paymentStatus      PaymentStatus @default(PENDING) @map("payment_status")
  deliveryDate       DateTime      @map("delivery_date") @db.Date
  deliveryTimeWindow String        @map("delivery_time_window")
  customerName       String        @map("customer_name")
  customerEmail      String        @map("customer_email")
  customerPhone      String        @map("customer_phone")
  deliveryAddress    Json          @map("delivery_address")
  customMessage      String?       @map("custom_message")
  deliveryOtp        String?       @map("delivery_otp")
  cancellationReason String?       @map("cancellation_reason")
  createdAt          DateTime      @default(now()) @map("created_at")
  updatedAt          DateTime      @updatedAt @map("updated_at")

  user               User          @relation("CustomerOrders", fields: [userId], references: [id])
  deliverySlot       DeliverySlot? @relation(fields: [deliverySlotId], references: [id])
  assignedRider      User?         @relation("RiderOrders", fields: [assignedRiderId], references: [id])
  items              OrderItem[]
  payment            Payment?

  @@map("orders")
}

model OrderItem {
  id           String         @id @default(uuid())
  orderId      String         @map("order_id")
  productId    String         @map("product_id")
  variantId    String         @map("variant_id")
  productTitle String         @map("product_title")
  variantLabel String         @map("variant_label")
  unitPrice    Decimal        @map("unit_price") @db.Decimal(10, 2)
  quantity     Int
  subtotal     Decimal        @db.Decimal(10, 2)
  isEggless    Boolean        @default(false) @map("is_eggless")
  customMessage String?       @map("custom_message")

  order        Order          @relation(fields: [orderId], references: [id], onDelete: Cascade)
  product      Product        @relation(fields: [productId], references: [id])
  variant      ProductVariant @relation(fields: [variantId], references: [id])

  @@map("order_items")
}

model Payment {
  id                String        @id @default(uuid())
  orderId           String        @unique @map("order_id")
  razorpayOrderId   String?       @unique @map("razorpay_order_id")
  razorpayPaymentId String?       @unique @map("razorpay_payment_id")
  razorpaySignature String?       @map("razorpay_signature")
  paymentMethod     PaymentMethod @map("payment_method")
  paymentStatus     PaymentStatus @default(PENDING) @map("payment_status")
  amount            Decimal       @db.Decimal(10, 2)
  currency          String        @default("INR")
  failureReason     String?       @map("failure_reason")
  refundId          String?       @unique @map("refund_id")
  refundStatus      String?       @map("refund_status")
  refundAmount      Decimal?      @map("refund_amount") @db.Decimal(10, 2)
  createdAt         DateTime      @default(now()) @map("created_at")
  updatedAt         DateTime      @updatedAt @map("updated_at")

  order             Order         @relation(fields: [orderId], references: [id], onDelete: Cascade)

  @@map("payments")
}

model CustomCakeRequest {
  id                String           @id @default(uuid())
  customerName      String           @map("customer_name")
  customerEmail     String           @map("customer_email")
  customerPhone     String           @map("customer_phone")
  eventDate         DateTime         @map("event_date") @db.Date
  guestCount        Int              @map("guest_count")
  flavorPreference  String           @map("flavor_preference")
  referenceImageUrl String?          @map("reference_image_url")
  designDescription String           @map("design_description")
  estimatedQuote    Decimal?         @map("estimated_quote") @db.Decimal(10, 2)
  status            CustomCakeStatus @default(SUBMITTED)
  adminNotes        String?          @map("admin_notes")
  createdAt         DateTime         @default(now()) @map("created_at")
  updatedAt         DateTime         @updatedAt @map("updated_at")

  @@map("custom_cake_requests")
}

model AuditLog {
  id         String   @id @default(uuid())
  actorId    String?  @map("actor_id")
  actorRole  String   @map("actor_role")
  action     String
  entityType String   @map("entity_type")
  entityId   String   @map("entity_id")
  oldValues  Json?    @map("old_values")
  newValues  Json?    @map("new_values")
  ipAddress  String?  @map("ip_address")
  createdAt  DateTime @default(now()) @map("created_at")

  actor      User?    @relation(fields: [actorId], references: [id])

  @@map("audit_logs")
}
```
