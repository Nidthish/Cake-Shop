# Complete Technology Stack & Third-Party Service Architecture

## 1. Executive Summary & Engineering Philosophy

This application is engineered as a modern, high-performance, and resilient artisanal cake and confectionery commerce platform. It is architected from first principles to ensure:
- **Zero Overselling**: Absolute inventory and delivery slot protection via PostgreSQL row-level pessimistic locking (`FOR UPDATE`).
- **Financial Precision**: Absolute avoidance of floating-point arithmetic errors by utilizing `DECIMAL(10, 2)` and integer paise (`amount * 100`).
- **Zero Stale Pricing**: Authoritative server-side pricing that invalidates cache upon administrative mutations.
- **Fail-Safe Payments**: Automated two-phase compensating refunds via Razorpay API if a database commit fails post-capture.
- **Lightweight Architecture**: Serverless-first compute, edge routing, zero vendor lock-in for object storage, and modular design.

---

## 2. Full-Stack Layered Architecture

```mermaid
flowchart TD
    subgraph ClientLayer["Frontend & Client Layer"]
        NextClient["Next.js 15 App Router (React 19)"]
        Tailwind["Tailwind CSS 3.4 (Design System)"]
        ThreeCanvas["Three.js (3D Interactive Custom Cake Studio)"]
        JSPDF["jsPDF (Client/Server Invoice Generation)"]
    end

    subgraph ServerLayer["Backend & Compute Layer"]
        RouteHandlers["Next.js Route Handlers (API / Edge Middleware)"]
        ZodValidation["Zod 3.24 (Type Inference & Runtime Validation)"]
        AuthSecurity["Stateless JWT & Web Crypto (HMAC-SHA256, OTP)"]
        RateLimiter["In-Memory Sliding-Window Rate Limiter"]
    end

    subgraph ServiceLayer["Third-Party Services & Cloud APIs"]
        RazorpaySDK["Razorpay API (UPI, NetBanking, Cards, Refunds)"]
        CloudflareR2["Cloudflare R2 Object Store (@aws-sdk/client-s3)"]
        Nodemailer["Nodemailer (Transactional Email / SMTP SSL 465)"]
        SMSGateway["SMS / WhatsApp Doorstep OTP Gateway"]
    end

    subgraph DataLayer["Data & Persistence Layer"]
        PrismaORM["Prisma ORM 5.22 (Schema, Migrations, Client)"]
        NeonDB["Neon Serverless PostgreSQL (WebSocket Pooler)"]
        InMemoryCache["Server-Side In-Memory Catalog Cache (60s TTL)"]
    end

    NextClient --> RouteHandlers
    ThreeCanvas --> RouteHandlers
    RouteHandlers --> ZodValidation
    RouteHandlers --> AuthSecurity
    RouteHandlers --> RateLimiter
    RouteHandlers --> RazorpaySDK
    RouteHandlers --> CloudflareR2
    RouteHandlers --> Nodemailer
    RouteHandlers --> SMSGateway
    RouteHandlers --> PrismaORM
    PrismaORM --> NeonDB
    RouteHandlers --> InMemoryCache
    InMemoryCache -.-> NeonDB
```

---

## 3. Technology Stack Breakdown (Module by Module)

### 3.1 Frontend & User Interface Layer

| Technology | Version | Purpose in Application | Usage Location |
| :--- | :--- | :--- | :--- |
| **Next.js** | `15.5.25` | Production full-stack framework with React Server Components (RSC), App Router, dynamic routing, metadata generation, and Edge Middleware. | Entire web platform (`app/`) |
| **React** | `19.2.8` | Core UI component engine utilizing concurrent features, Server Actions, and optimized state handling. | Storefront, Admin, Checkout |
| **React DOM** | `19.2.8` | Client-side DOM rendering and hydration engine. | Root layout & hydration |
| **Tailwind CSS** | `3.4.17` | Utility-first styling framework customized with bakery design tokens (luxury warm palettes, typography, responsive grids). | `tailwind.config.js`, UI components |
| **PostCSS & Autoprefixer** | `8.4.49` / `10.4.20` | CSS transformation and cross-browser vendor prefixing. | Build pipeline |
| **Three.js** | `0.170.0` | WebGL 3D rendering engine powering the interactive 3D Custom Cake Studio (cake tier scaling, frosting texture rendering, and rotational preview). | `components/cake-studio/ThreeCanvas.tsx` |
| **jsPDF** | `4.2.1` | Client and server-side PDF generation engine for instant download of tax invoices and kitchen dispatch sheets. | `lib/invoice.ts`, `/api/orders/[id]/invoice` |

---

### 3.2 Backend, Compute & API Layer

| Technology | Version | Purpose in Application | Usage Location |
| :--- | :--- | :--- | :--- |
| **Node.js Runtime** | `22.x LTS` | High-performance asynchronous JavaScript server runtime. | Next.js API Routes & Server Actions |
| **TypeScript** | `5.7.2` | Static type checking, strict null checks, and end-to-end interface contracts across client and server. | Entire repository (`tsconfig.json`) |
| **Zod** | `3.24.1` | Declarative schema validation library used for validating all inbound HTTP requests, query params, and JSON payloads. | `lib/validations.ts`, API routes |
| **Web Crypto API & Node Crypto** | Built-in | Cryptographic primitives for HMAC-SHA256 signature verification (Razorpay), timing-safe comparisons, and random 4-digit OTP generation. | `lib/crypto.ts`, `lib/razorpay.ts` |
| **Stateless JWT Engine** | Custom | Signed token generation for administrative role-based access control (RBAC) and delivery rider authentication. | `lib/jwt.ts`, `middleware.ts` |
| **Sliding-Window Rate Limiter** | Custom In-Memory | Protects sensitive endpoints (`/api/orders/place`, `/api/razorpay/create-order`) from automated abuse and brute-force attacks. | `lib/rate-limit.ts` |
| **Undici** | `8.11.2` | High-performance HTTP/1.1 client for optimized outbound webhooks and gateway calls. | Outbound API client |

---

### 3.3 Data, Caching & Persistence Layer

| Technology | Version | Purpose in Application | Usage Location |
| :--- | :--- | :--- | :--- |
| **Neon PostgreSQL** | Serverless 15+ | Primary relational ACID database with connection pooling over WebSockets, row-level locking, and automated scaling. | `lib/neon.ts`, cloud infrastructure |
| **Prisma ORM** | `5.22.0` | Type-safe database client, schema management, migration runner, and transaction manager (`prisma.$transaction`). | `prisma/schema.prisma`, `lib/prisma.ts` |
| **@neondatabase/serverless**| `1.2.0` | Direct serverless driver optimized for Neon database queries with sub-millisecond connection setup. | `lib/neon.ts`, transactional SQL |
| **In-Memory Catalog Cache** | Custom | 60-second TTL cache for storefront catalog browsing, instantly purged on administrative mutations via `invalidateProductCache()`. | `lib/products.ts` |

---

## 4. Third-Party APIs & Cloud Services Matrix

| Service / Provider | Purpose & Responsibilities | SDK / Package | Environment Variables | Failure Handling & Resilience |
| :--- | :--- | :--- | :--- | :--- |
| **Razorpay** | **Payment Gateway**: Processes online payments (UPI, Cards, NetBanking), order generation, webhook events, and automated compensating refunds. | `razorpay` (`2.9.8`) | `RAZORPAY_KEY_ID`<br>`RAZORPAY_KEY_SECRET`<br>`RAZORPAY_WEBHOOK_SECRET` | **Compensating Refund**: If database transaction fails post-capture, server immediately calls `razorpay.payments.refund()` with speed `optimum`. |
| **Cloudflare R2** | **S3-Compatible Object Store**: Zero-egress cost storage for high-resolution product photos, custom cake reference uploads, and banners. | `@aws-sdk/client-s3` (`3.1152.0`) | `CLOUDFLARE_R2_ACCOUNT_ID`<br>`CLOUDFLARE_R2_ACCESS_KEY_ID`<br>`CLOUDFLARE_R2_SECRET_ACCESS_KEY`<br>`CLOUDFLARE_R2_BUCKET_NAME`<br>`NEXT_PUBLIC_R2_PUBLIC_URL` | Pre-signed upload URLs with strict MIME type validation (`image/jpeg`, `image/png`, `image/webp`) and 10MB file limit. Fallback to placeholder assets if unavailable. |
| **Nodemailer (SMTP)** | **Transactional Email Service**: Dispatches order confirmations, payment receipts, custom cake quotations, and cancellation notices. | `nodemailer` (`10.0.11`)<br>`@types/nodemailer` | `SMTP_HOST`<br>`SMTP_PORT` (`465`)<br>`SMTP_USER`<br>`SMTP_PASS`<br>`EMAIL_FROM` | Non-blocking asynchronous delivery; email failures do not roll back checkout transactions; logged for administrative review. |
| **SMS / WhatsApp Gateway** | **Doorstep OTP & Status Alerts**: Transmits real-time status updates and the 4-digit handover OTP required for delivery confirmation. | REST Webhooks | `SMS_GATEWAY_API_KEY`<br>`WHATSAPP_AUTH_TOKEN` | Generates secure cryptographic OTP and renders fallback OTP on customer order tracking screen if SMS delivery is delayed. |
| **Neon Cloud Infrastructure** | **Serverless PostgreSQL Database**: Hosts relational tables with automated branching, point-in-time recovery, and pooling. | `@neondatabase/serverless` | `DATABASE_URL` | Pooler connection string (`sslmode=require`) with retry backoff and fallback to read replicas if read-only queries. |

---

## 5. Architectural Deep-Dive by Functional Module

### 5.1 Storefront & Catalog Module
- **Frontend**: Next.js Server Components for SEO-optimized HTML rendering.
- **Backend**: `/api/products` endpoint serving cached JSON payloads.
- **Cache Strategy**: In-memory cache with 60-second TTL. If an admin edits a cake price or toggles "Pause Sales", `invalidateProductCache()` purges the cache immediately.
- **Dietary Filter**: 100% Eggless toggle and multi-tier category filtering executed via client-side state combined with URL search parameters.

### 5.2 3D Custom Cake Studio Module
- **Engine**: Three.js (`0.170.0`) WebGL canvas embedded in React.
- **Features**:
  - Parametric 3D cake tiers (Single, 2-tier, 3-tier) dynamically generated with procedural geometries (`CylinderGeometry`).
  - Dynamic procedural frosting shader simulating satin fondant and textured buttercream.
  - Interactive orbital camera controls with pinch-to-zoom and 360-degree rotation.
- **Photo Upload**: Customer reference pictures uploaded directly to Cloudflare R2 via pre-signed S3 URLs.

### 5.3 Authoritative Pricing & Cart Module
- **Engine**: `lib/pricing.ts`
- **Math Integrity**:
  - Uses exact decimal mathematics; client prices are completely ignored.
  - Computes subtotal, applies dynamic time-bounded offers (`ProductOffer`), calculates 5% GST tax, and adds slot-based delivery fees.
- **Business Boundaries**:
  - ₹300 subtotal minimum order enforcement.
  - ₹1,000 subtotal ceiling for Cash on Delivery (COD).

### 5.4 Concurrency-Locked Checkout Module
- **Engine**: `lib/orders.ts` (`createOrderAtomic`)
- **Isolation Level**: PostgreSQL `READ COMMITTED` with explicit pessimistic row locks:
  ```sql
  SELECT id, is_available FROM product_variants WHERE id = $1 FOR UPDATE;
  SELECT reserved_count, capacity_limit FROM delivery_slots WHERE ... FOR UPDATE;
  ```
- **Guarantees**:
  - Deadlock prevention via alphabetical sorting of variant IDs.
  - Hard capacity limits on delivery slots (max 30 orders per window) preventing holiday kitchen overbooking.

### 5.5 Payment Processing & Reconciliation Module
- **Engine**: `lib/razorpay.ts`, `app/api/razorpay/*`
- **Flow**:
  1. Server initiates order in Razorpay with exact paise amount (`amount * 100`).
  2. Customer completes checkout via Razorpay Modal (UPI, Cards).
  3. Server verifies HMAC-SHA256 signature using `RAZORPAY_KEY_SECRET`.
  4. If database transaction fails, server executes automated compensating refund.
  5. Asynchronous server-to-server webhook endpoint (`/api/razorpay/webhook`) catches dropped client sessions.

### 5.6 Delivery Logistics & OTP Handover Module
- **Endpoints**: `app/api/delivery/orders/*`
- **Security**:
  - When an order enters `OUT_FOR_DELIVERY`, server generates a cryptographically random 4-digit numeric code (`crypto.randomInt(1000, 9999)`).
  - Code is dispatched via SMS and hidden from the rider.
  - Rider must submit customer's verbal OTP at doorstep via `/api/delivery/orders/[id]/deliver` to complete handover.

### 5.7 Admin Operations & Media Management Module
- **Endpoints**: `app/api/admin/*`
- **RBAC**: Protected by Next.js middleware inspecting HTTP-only JWT cookies (`SUPERADMIN`, `ADMIN`, `STAFF`).
- **Features**:
  - Instant "Pause Sales" toggle with zero-downtime cache invalidation.
  - Kitchen dispatch sheet generation with visual eggless dietary badges.
  - Direct media upload pipeline to Cloudflare R2 via AWS SDK v3.
  - Automated Razorpay refunds for admin-cancelled orders.

---

## 6. Environment Variables & Secret Topology

```bash
# ------------------------------------------------------------------------------
# 1. DATABASE CONFIGURATION (Neon PostgreSQL Serverless)
# ------------------------------------------------------------------------------
DATABASE_URL="postgresql://user:password@ep-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require"

# ------------------------------------------------------------------------------
# 2. SECURITY & AUTHENTICATION
# ------------------------------------------------------------------------------
JWT_SECRET="super_secret_jwt_signing_key_min_32_characters"
INITIAL_ADMIN_EMAIL="admin@artisanbakery.com"
INITIAL_ADMIN_PASSWORD="StrongHashedPassword123!"

# ------------------------------------------------------------------------------
# 3. RAZORPAY PAYMENT GATEWAY
# ------------------------------------------------------------------------------
NEXT_PUBLIC_RAZORPAY_KEY_ID="rzp_live_xxxxxxxxxxxxx"
RAZORPAY_KEY_ID="rzp_live_xxxxxxxxxxxxx"
RAZORPAY_KEY_SECRET="your_razorpay_secret_key"
RAZORPAY_WEBHOOK_SECRET="your_webhook_signing_secret"

# ------------------------------------------------------------------------------
# 4. CLOUDFLARE R2 OBJECT STORAGE (S3-Compatible)
# ------------------------------------------------------------------------------
CLOUDFLARE_R2_ACCOUNT_ID="your_cloudflare_account_id"
CLOUDFLARE_R2_ENDPOINT="https://your_account_id.r2.cloudflarestorage.com"
CLOUDFLARE_R2_ACCESS_KEY_ID="your_r2_access_key_id"
CLOUDFLARE_R2_SECRET_ACCESS_KEY="your_r2_secret_access_key"
CLOUDFLARE_R2_BUCKET_NAME="artisanbakery-assets"
NEXT_PUBLIC_R2_PUBLIC_URL="https://images.artisanbakery.com"

# ------------------------------------------------------------------------------
# 5. TRANSACTIONAL EMAIL (Nodemailer SMTP SSL 465)
# ------------------------------------------------------------------------------
SMTP_HOST="smtp.gmail.com"
SMTP_PORT=465
SMTP_USER="orders@artisanbakery.com"
SMTP_PASS="xxxx-xxxx-xxxx-xxxx"
EMAIL_FROM="Artisan Bakery <orders@artisanbakery.com>"

# ------------------------------------------------------------------------------
# 6. SITE CANONICAL DOMAIN
# ------------------------------------------------------------------------------
NEXT_PUBLIC_SITE_URL="https://www.artisanbakery.com"
```

---

## 7. Development, Quality & Test Tooling

- **TSX (`4.23.13`)**: TypeScript Execute engine enabling instant execution of migration scripts, database seeders, and security suites without prior transpilation.
- **Playwright (`1.63.0`)**: End-to-end browser automation framework for headless testing of critical checkout paths, cart additions, and payment webhooks.
- **ESLint (`9.17.0`) & `eslint-config-next` (`15.5.25`)**: Static code analysis enforcing clean code architecture, preventing memory leaks, and guarding React hooks dependencies.
- **Custom Security Suite (`tests/security-suite.ts`)**: In-repo automated regression suite testing 18 mission-critical scenarios:
  1. Negative/excessive quantity injections
  2. Subtotal and 5% GST calculations
  3. Razorpay HMAC signature forgery detection
  4. Idempotency key duplication protection
  5. Neon PostgreSQL atomic transaction rollbacks
