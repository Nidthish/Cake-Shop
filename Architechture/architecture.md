# Technical Architecture & System Infrastructure Specification

## 1. High-Level System Architecture

```mermaid
graph TD
    subgraph Clients["Client Layer"]
        Storefront["Storefront Web (Next.js 15 SSR/ISR)"]
        AdminApp["Admin Dashboard (/admin)"]
        RiderApp["Delivery Rider Mobile App (/delivery)"]
    end

    subgraph Edge["Edge & Networking Layer"]
        Cloudflare["Cloudflare Edge Network & CDN"]
        SecurityHeaders["Security Headers (CSP, HSTS, X-Frame)"]
        RateLimiter["Sliding-Window Rate Limiter"]
    end

    subgraph Application["Next.js App Router Application Layer"]
        Router["Route Handlers (REST / JSON API)"]
        ZodVal["Zod Input Validation Engine"]
        AuthService["PBKDF2 & JWT Authentication Service"]
        PricingEngine["Authoritative Server Pricing Engine"]
        OrderService["Atomic Order Checkout & Slot Management"]
        PaymentService["Razorpay HMAC Verification & Refund Engine"]
        CatalogCache["In-Memory Catalog Cache (60s TTL)"]
    end

    subgraph Persistence["Data & Storage Layer"]
        PrismaORM["Prisma ORM (Connection Pooler)"]
        PostgreSQL[("PostgreSQL 15+ (Neon Serverless)")]
        R2Storage[("Cloudflare R2 Object Storage (Images)")]
        SMTPServer["Transactional Email Engine (SMTP)"]
        RazorpayGateway["Razorpay Payment Gateway API"]
    end

    Clients --> Edge
    Edge --> Application
    Router --> ZodVal
    ZodVal --> AuthService
    ZodVal --> PricingEngine
    PricingEngine --> CatalogCache
    OrderService --> PrismaORM
    PaymentService --> RazorpayGateway
    PrismaORM --> PostgreSQL
    Application --> R2Storage
    Application --> SMTPServer
```

---

## 2. Technology Stack & Component Inventory

| Component / Subsystem | Technology Choice | Architectural Justification |
| :--- | :--- | :--- |
| **Fullstack Framework** | **Next.js 15.5+ (App Router)** | Hybrid SSG/ISR for instant catalog loads, combined with dynamic Node.js Route Handlers for cryptographically secure payment execution. |
| **Language & Typing** | **TypeScript 5.7+** | End-to-end type safety across database schemas, Zod validators, API contracts, and client states. |
| **Relational Database** | **PostgreSQL 15+ (Neon Serverless)** | ACID compliance, transactional concurrency locking (`SELECT FOR UPDATE`), JSON aggregations, and resilient connection pooling. |
| **Object-Relational Mapping** | **Prisma ORM 5.22+** | Type-safe query building, migration management, and single-statement transaction management (`prisma.$transaction`). |
| **Payment Gateway** | **Razorpay Server SDK 2.9+** | Native support for UPI, Cards, NetBanking, constant-time HMAC-SHA256 signature verification, and automated refund APIs. |
| **Object Storage** | **Cloudflare R2 / AWS S3 SDK** | Zero-egress-fee distributed storage for product images and custom cake video references. |
| **Runtime Security** | **Node.js Native `node:crypto`** | Constant-time comparisons (`crypto.timingSafeEqual`) and PBKDF2 salt-hash password protection. |
| **Validation Layer** | **Zod 3.24+** | Strict runtime schema parsing for request parameters, delivery coordinates, and schedule payloads. |
| **Styling & Design System** | **Tailwind CSS 3.4+** | Utility-first, zero-runtime CSS footprint, replacing heavyweight 3D canvas libraries with high-performance CSS GPU transforms. |

---

## 3. The 7 Pillars of Production Optimization

### 3.1 Pillar 1: Single Source of Truth with On-Demand Tag Invalidation
* **The Architecture**: Discard static JSON files as a primary source. Store all catalog items, variants, and prices in PostgreSQL.
* **The Cache Mechanism**: Implement Next.js `unstable_cache` or 60-second in-memory RAM caching for catalog reads (`getCachedCatalog()`).
* **Instant Mutation Sync**: When an administrator modifies a price or creates a product in PostgreSQL, the system triggers `invalidateProductCache()`. In-memory cache is purged in **0ms**, guaranteeing zero split-brain data states.

### 3.2 Pillar 2: Sub-30ms Database Latency via Regional Co-location
* **The Architecture**: Ensure PostgreSQL instances and serverless compute regions are co-located in the same geographic region (e.g., Mumbai / Southeast Asia).
* **Connection Pooling**: Use pooled database endpoints (e.g., PgBouncer / Neon connection pooling) with `connect_timeout=30` and max connection limits to prevent serverless connection exhaustion.

### 3.3 Pillar 3: Non-Blocking Background I/O (Next.js `after()`)
* **The Architecture**: Transactional email dispatch (order receipts, delivery notifications) is decoupled from the critical HTTP response path.
* **Execution**: Checkout endpoints return `{ success: true, orderId }` to the browser in **<80ms**. The email transmission runs asynchronously via `after()` or non-blocking tasks, eliminating Gmail SMTP connection delays.

### 3.4 Pillar 4: Atomic Transactions & Concurrency Locking
* **The Architecture**: Eliminate multi-step un-transactional inserts.
* **Implementation**: Bundle customer upsert, delivery slot capacity checks, variant row locks (`FOR UPDATE`), order creation, line item snapshots, and payment initialization into a single atomic `prisma.$transaction`.
* **Rollback Invariant**: If any sub-query fails, PostgreSQL rolls back all mutations. Zero orphaned records can ever exist.

### 3.5 Pillar 5: Distributed Security & Sliding-Window Rate Limiting
* **The Architecture**: Defend against credential stuffing, checkout spamming, and API scraping.
* **Rules**:
  - Admin Login: 5 requests / 15 minutes per IP.
  - Checkout & Payment: 10 requests / minute per IP.
  - Public Catalog: 60 requests / minute per IP.

### 3.6 Pillar 6: Zero-Bloat Mobile Client Performance
* **The Architecture**: Purge unnecessary 600KB+ 3D WebGL runtimes (Three.js).
* **Optimization**: Rely on hardware-accelerated CSS GPU transforms and optimized WebP/AVIF imagery via Next.js `<Image />`, achieving 98+ Core Web Vitals on mobile devices.

### 3.7 Pillar 7: Clean Layered Service Architecture
* **The Structure**:
  ```
  Route Handler (HTTP, Status Codes)
       ↓
  Zod Validator (Schema & Type Assertion)
       ↓
  Service Layer (Business Rules & Calculations)
       ↓
  Repository / Prisma Layer (Database Queries & Transactions)
       ↓
  PostgreSQL Database
  ```
  Route handlers remain thin; complex business logic is isolated in pure, testable service modules.

---

## 4. Security Boundaries & Threat Modeling

```mermaid
flowchart TD
    Attacker[Threat Actor / Malicious Client]
    
    Attacker -- 1. Price Tampering Attack --> Def1[Defense: Server Discards Client Prices]
    Attacker -- 2. Timing Attack on Signature --> Def2[Defense: crypto.timingSafeEqual Constant-Time]
    Attacker -- 3. Order ID Swapping Attack --> Def3[Defense: Assert order.razorpayOrderId === payload.id]
    Attacker -- 4. Double-Click / Race Condition --> Def4[Defense: PostgreSQL Atomic Transaction & Idempotency Key]
    Attacker -- 5. Brute Force Login Attack --> Def5[Defense: Sliding Window Rate Limiter 5/15m]
    Attacker -- 6. SQL Injection Attack --> Def6[Defense: Prisma Parameterized SQL Queries]
```

1. **Price Tampering Defense**: The server reads only `productId`, `weight`, and `quantity` from client requests. Prices, discounts, and tax values in the client payload are completely ignored.
2. **Timing Attack Protection**: HMAC signatures are verified using `crypto.timingSafeEqual` over fixed-length buffers. Early-exit string comparisons (`===`) are strictly forbidden.
3. **Payment Swapping Defense**: The verification handler verifies that the `razorpay_order_id` in the signature matches the server's registered order record. An attacker cannot use a valid payment signature from an inexpensive order to settle an expensive one.
4. **Idempotent Checkout**: A client-generated `idempotencyKey` prevents duplicate database inserts and double-billing on network retries.
5. **Role-Based Access Control (RBAC)**: Enforced via cryptographic JWT session cookies (`admin_token`, `httpOnly: true, secure: true, sameSite: strict`). Superadmin privileges are validated at the route boundary.
