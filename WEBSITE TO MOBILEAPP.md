# WEBSITE TO MOBILE APP: ARCHITECTURE, SECURITY & API SPECIFICATION
**Lollipop Cake Shop — Comprehensive Multi-Platform Integration Blueprint**
*Document Version: 2.4.0 • Environment: Production / Staging • Target Platforms: Flutter / React Native (iOS & Android)*

---

## 1. Executive Summary & Architectural Overview

This document specifies the end-to-end technical architecture, security model, data contracts, and administrative synchronization pipelines connecting the **Lollipop Cake Shop** Next.js backend to native/cross-platform mobile applications (**Customer Experience App** and **Delivery Rider Fleet App**), as well as mobile administrative workflows.

### 1.1 The Multi-Client Ecosystem

The Lollipop commerce platform operates on a unified database engine (**PostgreSQL via Neon / Prisma**) with three distinct operational clients:

1. **Web Storefront (`lollipopcakeshop.in`)**: Server-Side Rendered (Next.js App Router) for search engine discovery, desktop cake customization, and browser-based guest checkouts.
2. **Customer Mobile Application (iOS & Android)**: High-performance shopping experience featuring localized offline catalog caching, native Razorpay UPI intent flows (Google Pay, PhonePe, Paytm), push notifications, and live doorstep tracking.
3. **Delivery Rider Mobile Application (iOS & Android)**: Low-latency field application designed for fragile cake transport logistics, cold-chain handling, route navigation, Cash on Delivery (COD) cash collection, and mandatory 4-digit OTP handover verification.
4. **Admin Mobile Management (Responsive Portal / Admin App)**: Operational dashboard enabling store managers to toggle product availability in real-time, dispatch orders, review custom cake inquiries, and issue instant refunds.

```mermaid
flowchart TD
    subgraph MobileClients["Mobile Client Tier"]
        CustomerApp["📱 Customer Mobile App\n(Flutter / React Native)"]
        RiderApp["🛵 Delivery Rider App\n(Flutter / React Native)"]
        AdminMobile["🛠️ Store Manager Mobile\n(Admin App / Web)"]
    end

    subgraph EdgeGateway["API Gateway & Security Layer (Next.js)"]
        WAF["WAF & Cloudflare CDN\nSSL Pinning & Rate Limiting"]
        AuthMiddleware["JWT & Attestation Guard\nHMAC Signature Verification"]
        InMemCache["In-Memory Catalog Cache\n60s TTL + Event Invalidation"]
    end

    subgraph Microservices["Backend Services & Cloud Infrastructure"]
        CatalogSvc["Catalog & Pricing Engine\n(Authoritative Rule Engine)"]
        OrderSvc["Order State Machine &\nConcurrency Slot Locking"]
        DeliverySvc["Delivery Logistics &\nOTP Handover Engine"]
        R2Storage["Cloudflare R2 Bucket\n(Product & Custom Cake Media)"]
        RazorpayGateway["Razorpay Payments SDK\n(Orders, Verify, Refunds)"]
        NotificationHub["FCM / APNs Gateway &\nFast2SMS / Resend Email"]
    end

    subgraph DataPlane["Data Persistence Tier"]
        PostgreSQL[("PostgreSQL (Neon Live DB)\nACID Transactions & Row Locks")]
    end

    CustomerApp -->|HTTPS / TLS 1.3 / Bearer Token| WAF
    RiderApp -->|HTTPS / TLS 1.3 / Bearer Token| WAF
    AdminMobile -->|HTTPS / Secure Cookie / Bearer| WAF

    WAF --> AuthMiddleware
    AuthMiddleware --> InMemCache
    AuthMiddleware --> CatalogSvc
    AuthMiddleware --> OrderSvc
    AuthMiddleware --> DeliverySvc

    CatalogSvc --> PostgreSQL
    OrderSvc --> PostgreSQL
    DeliverySvc --> PostgreSQL

    CatalogSvc -.-> R2Storage
    OrderSvc -.-> RazorpayGateway
    OrderSvc -.-> NotificationHub
    DeliverySvc -.-> NotificationHub
```

---

## 2. Generic API Standards & Communication Protocol

All mobile endpoints conform to standard RESTful patterns, strict JSON payloads, predictable HTTP status codes, and normalized response envelopes.

### 2.1 Transport & Networking Standards

| Property | Standard Specification | Notes |
| :--- | :--- | :--- |
| **Protocol** | HTTPS over TLS 1.3 | TLS 1.2 minimum acceptable; TLS 1.0/1.1 rejected. |
| **Base URL (Production)** | `https://www.lollipopcakeshop.in/api/v1` | Reverse-proxied to internal Next.js App Router routes. |
| **Base URL (Staging)** | `https://staging.lollipopcakeshop.in/api/v1` | Isolated testing environment. |
| **Media Host (CDN)** | `https://images.lollipopcakeshop.in` | Cloudflare R2 bucket storage with global edge caching. |
| **Character Set** | `UTF-8` | Strictly enforced for emojis in cake greetings and messages. |
| **Content-Type** | `application/json; charset=utf-8` | `multipart/form-data` reserved for cake reference media. |
| **Time Format** | ISO 8601 UTC (`YYYY-MM-DDTHH:mm:ss.sssZ`) | Display conversion occurs locally in Indian Standard Time (`IST = UTC+05:30`). |
| **Monetary Convention** | Dual Notation | Integer **Paise** (`110250`) for Razorpay SDK; Decimal **Rupees** (`1102.50`) for UI display. |

---

### 2.2 Standardized JSON Envelopes

To prevent mobile parsing crashes and handle unexpected errors uniformly across iOS and Android, all responses utilize deterministic envelopes.

#### 2.2.1 Standard Success Envelope
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Resource retrieved successfully.",
  "timestamp": "2026-11-06T14:30:00.000Z",
  "data": {},
  "meta": {
    "version": "1.0",
    "serverTime": "2026-11-06T20:00:00+05:30"
  }
}
```

#### 2.2.2 Standard Paginated Success Envelope
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Products retrieved successfully.",
  "timestamp": "2026-11-06T14:30:00.000Z",
  "data": [],
  "pagination": {
    "total": 133,
    "page": 1,
    "limit": 20,
    "totalPages": 7,
    "hasNext": true,
    "hasPrev": false
  }
}
```

#### 2.2.3 Standard Error Envelope
```json
{
  "success": false,
  "statusCode": 400,
  "error": {
    "code": "SLOT_CAPACITY_EXCEEDED",
    "message": "Delivery slot '04:00 PM - 07:00 PM' on 2026-11-08 is fully booked.",
    "trackingId": "req_trn_88291047",
    "fieldErrors": [
      {
        "field": "schedule.timeSlot",
        "message": "Fulfillment ceiling reached for this date and time window."
      }
    ]
  },
  "timestamp": "2026-11-06T14:30:00.000Z"
}
```

---

## 3. Mobile Endpoint Security Architecture (Defense-in-Depth)

Mobile endpoints face different threat vectors than web browsers: they lack `HttpOnly` cookie sandboxing, can be decompiled, run on compromised (rooted/jailbroken) operating systems, and are vulnerable to man-in-the-middle (MITM) proxy interception (Charles / Burp Suite). The security architecture implements an 8-layer defense model.

```mermaid
flowchart LR
    A[Mobile Device] -->|1. TLS Pinning| B[SSL / TLS Layer]
    B -->|2. App Attestation| C[Play Integrity / DeviceCheck]
    C -->|3. Request Signature| D[HMAC Replay Guard]
    D -->|4. WAF & Rate Limiter| E[Rate Limiter]
    E -->|5. Token Validation| F[JWT Bearer Guard]
    F -->|6. RBAC Verification| G[Role Guard]
    G -->|7. Authoritative Logic| H[ACID Database Execution]
```

---

### 3.1 Authentication & Token Lifecycle

Unlike web browsers that use `admin_token` cookies with `SameSite=Strict`, mobile clients authenticate via standard RFC 6750 **Bearer Tokens** stored in the device's hardware-backed keystore:
- **iOS**: Secure Enclave / iOS Keychain Services (`kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`).
- **Android**: Android Keystore Provider with `EncryptedSharedPreferences` (AES-256 GCM).
- **Flutter / React Native**: Wrapped via `flutter_secure_storage` or `react-native-keychain`.

#### 3.1.1 Dual-Token Architecture (Access + Refresh)

```mermaid
sequenceDiagram
    autonumber
    actor App as Mobile Client
    participant Auth as /api/v1/auth
    participant Redis as Redis / DB Session Store
    participant DB as PostgreSQL

    App->>Auth: POST /customer/verify-otp { phone, otp }
    Auth->>DB: Validate OTP & Fetch User
    Auth->>Redis: Store Refresh Token (UUIDv4) with 30-day TTL
    Auth-->>App: 200 OK { accessToken (15m), refreshToken (30d), user }
    Note over App: Stores both in Hardware Keystore

    App->>Auth: Subsequent API Calls [Authorization: Bearer accessToken]
    Note over App: Access Token expires after 15 mins (401 Unauthorized)

    App->>Auth: POST /auth/refresh { refreshToken }
    Auth->>Redis: Validate & Revoke old Refresh Token (Rotation)
    Auth->>Redis: Issue new Refresh Token
    Auth-->>App: 200 OK { accessToken (new), refreshToken (new) }
```

- **Access Token (Short-Lived: 15 minutes)**:
  - Cryptographically signed using **HMAC-SHA256** with `JWT_SECRET`.
  - Statelessly validated on every request.
  - Payload claims:
    ```json
    {
      "userId": "42",
      "email": "customer@example.com",
      "phone": "9876543210",
      "role": "CUSTOMER",
      "deviceId": "a8f3b20c-1129-4e78-bc42-992147",
      "iat": 1730900000,
      "exp": 1730900900
    }
    ```
- **Refresh Token (Long-Lived: 30 days)**:
  - Opaque cryptographically random 256-bit string stored in Redis / PostgreSQL with user and device binding.
  - **Single-Use Rotation**: Using a refresh token revokes it immediately and issues a new pair. If an already-used token is received, the system flags token theft and revokes all active sessions for that user.

---

### 3.2 Mobile-Specific Security Enforcements

#### 3.2.1 SSL / TLS Certificate Pinning
To prevent malicious proxy inspection of customer data, payment details, or delivery OTPs, mobile applications pin the Subject Public Key Info (SPKI) hashes of the production domain certificates.

* Android Configuration (`res/xml/network_security_config.xml`):
```xml
<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <domain-config cleartextTrafficPermitted="false">
        <domain includeSubdomains="true">lollipopcakeshop.in</domain>
        <pin-set expiration="2027-12-31">
            <!-- Primary Cloudflare Edge Certificate SHA-256 Pin -->
            <pin digest="SHA-256">y8Jz8Qy8rQp5O...primary_pin...</pin>
            <!-- Backup / Fallback Certificate Pin -->
            <pin digest="SHA-256">t9Kz7Px2wLs6M...backup_pin...</pin>
        </pin-set>
    </domain-config>
</network-security-config>
```

#### 3.2.2 Cryptographic Request Signing & Anti-Replay Protection
Critical mutations (such as checkout initiation, Razorpay payment verification, and delivery OTP confirmation) require tamper-evident request signing:

```http
POST /api/v1/delivery/orders/ORD-20261106-9124/deliver HTTP/1.1
Host: www.lollipopcakeshop.in
Authorization: Bearer eyJhbGciOiJIUzI1NiIsIn...
X-Device-Id: 550e8400-e29b-41d4-a716-446655440000
X-Timestamp: 1730901240
X-Nonce: e82fbc13-81a4-44bf-a9f9-672580797123
X-Signature: c8b9e6918d361b1836f332ef484d852030f2b234149e6d97cbebc80c102a9916
Content-Type: application/json
```

- **Signature Formula**:
  $$\text{Payload} = \text{Method} + "\&" + \text{Path} + "\&" + \text{X-Timestamp} + "\&" + \text{X-Nonce} + "\&" + \text{RawBody}$$
  $$\text{X-Signature} = \text{HMAC-SHA256}(\text{Payload}, \text{ClientAppSecret})$$
- **Anti-Replay Validation**:
  - The server asserts $|T_{\text{server}} - T_{\text{client}}| \le 300\text{ seconds}$ (5 minutes drift limit).
  - The `X-Nonce` is recorded in Redis with a 5-minute TTL. Duplicate nonces within the window are rejected with `409 Conflict`.

#### 3.2.3 Client Device Attestation & Root/Jailbreak Detection
- **Android**: Integrates **Google Play Integrity API**. Verifies `MEETS_DEVICE_INTEGRITY` and `MEETS_BASIC_INTEGRITY` tokens before sensitive payment or rider operations.
- **iOS**: Uses **DeviceCheck** and **DCAppAttestService** to assert that requests originate from an unmodified, genuine App Store binary.
- **Client-Side Checks**: Applications check for `su` binaries, Magisk, Substrate, Frida hooks, and Cydia substrates. Rooted devices are blocked from running the Rider app to prevent GPS location spoofing during cake delivery.

#### 3.2.4 Rate Limiting & Brute-Force Mitigations
Rate limits are applied at the edge using sliding-window counters keyed by **IP + Device ID + User ID**:

| Endpoint Category | Window | Max Requests | Exceeded Action |
| :--- | :--- | :--- | :--- |
| **Customer Send OTP** | 10 Minutes | 3 requests per phone | 429 Too Many Requests |
| **Customer Verify OTP** | 15 Minutes | 5 attempts per phone | Lock verification for 15m |
| **Rider / Admin Login** | 15 Minutes | 10 attempts per IP | Lock IP for 30m |
| **Catalog Browsing (`/products`)** | 1 Minute | 120 requests per IP | 429 with `Retry-After: 60` |
| **Order Placement (`/place`)** | 1 Minute | 10 requests per user | 429 Too Many Requests |
| **Rider Handover (`/deliver`)** | 1 Minute | 20 requests per rider | 429 Too Many Requests |

---

## 4. Master Mobile Endpoint Inventory

The following table details all mobile endpoints across Customer, Rider, and Admin mobile applications:

| Method | Endpoint Route | Auth Required | Authorized Roles | Description | Cache / Rate Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **POST** | `/api/v1/auth/customer/send-otp` | None | Public | Send 6-digit SMS OTP for login/signup | 3 / 10 min |
| **POST** | `/api/v1/auth/customer/verify-otp` | None | Public | Verify OTP & issue access/refresh tokens | 5 / 15 min |
| **POST** | `/api/v1/auth/rider/login` | None | Public | Rider login via phone/email & password | 10 / 15 min |
| **POST** | `/api/v1/auth/admin/login` | None | Public | Admin login via email & password | 5 / 15 min |
| **POST** | `/api/v1/auth/refresh` | Refresh Token | All Authenticated | Rotate refresh token & issue access token | 30 / min |
| **POST** | `/api/v1/auth/logout` | Bearer Token | All Authenticated | Revoke refresh token & device session | Unlimited |
| **GET** | `/api/v1/auth/me` | Bearer Token | All Authenticated | Retrieve authenticated user profile | 60 / min |
| **GET** | `/api/v1/products` | None | Public | Get active product catalog with variants | In-Memory (60s) |
| **GET** | `/api/v1/products/[slug]` | None | Public | Retrieve single product details & offers | In-Memory (60s) |
| **GET** | `/api/v1/categories` | None | Public | Retrieve category taxonomy & thumbnails | In-Memory (300s) |
| **POST** | `/api/v1/cart/price` | None | Public / Customer | Server-authoritative order recomputation | 60 / min |
| **POST** | `/api/v1/custom-cakes/inquire` | Optional | Guest / Customer | Submit custom cake brief with R2 image | 10 / min |
| **GET** | `/api/v1/custom-cakes/[id]` | Bearer Token | Customer / Admin | Get status and quote of custom cake | 30 / min |
| **POST** | `/api/v1/orders/place` | Optional | Guest / Customer | Place direct Cash on Delivery (COD) order | 10 / min |
| **POST** | `/api/v1/razorpay/create-order` | Optional | Guest / Customer | Create authoritative Razorpay order ID | 10 / min |
| **POST** | `/api/v1/razorpay/verify-payment` | Optional | Guest / Customer | Verify HMAC signature & confirm order | 10 / min |
| **GET** | `/api/v1/orders/[orderNumber]/track` | Optional | Customer / Phone | Real-time order tracking & delivery timeline | 60 / min |
| **GET** | `/api/v1/orders/my-orders` | Bearer Token | Customer | Paginated order history for logged-in user | 30 / min |
| **GET** | `/api/v1/orders/[id]/invoice` | Optional | Customer / Admin | Download/stream PDF invoice | 20 / min |
| **GET** | `/api/v1/delivery/orders` | Bearer Token | `RIDER`, `ADMIN` | List active assigned orders for courier | 60 / min |
| **GET** | `/api/v1/delivery/orders/[id]` | Bearer Token | `RIDER`, `ADMIN` | Get route address, maps link, order details | 60 / min |
| **POST** | `/api/v1/delivery/orders/[id]/otp` | Bearer Token | `RIDER`, `ADMIN` | Resend 4-digit handover OTP to customer | 3 / 10 min |
| **POST** | `/api/v1/delivery/orders/[id]/deliver` | Bearer Token | `RIDER`, `ADMIN` | Verify OTP, record cash, mark DELIVERED | 20 / min |
| **POST** | `/api/v1/delivery/orders/[id]/cancel` | Bearer Token | `RIDER`, `ADMIN` | Mark delivery failed with audit reason | 10 / min |
| **POST** | `/api/v1/delivery/sync-queue` | Bearer Token | `RIDER` | Flush offline completed delivery handovers | 30 / min |
| **GET** | `/api/v1/admin/orders` | Bearer Token | `ADMIN`, `SUPERADMIN` | Query orders with date filters and stats | 60 / min |
| **PUT** | `/api/v1/admin/orders` | Bearer Token | `SUPERADMIN` | Update order status or assign rider | 30 / min |
| **POST** | `/api/v1/admin/orders/cancel` | Bearer Token | `ADMIN`, `SUPERADMIN` | Cancel order and trigger online refund | 30 / min |
| **PUT** | `/api/v1/admin/products/[id]` | Bearer Token | `ADMIN`, `SUPERADMIN` | Toggle product active status (Kill Switch) | 30 / min |
| **POST** | `/api/v1/admin/custom-cakes/[id]/quote`| Bearer Token| `ADMIN`, `SUPERADMIN` | Submit pricing quote for custom cake | 30 / min |
| **POST** | `/api/v1/devices/fcm-token` | Bearer Token | All Authenticated | Register/refresh FCM device token | 10 / min |
| **GET** | `/api/v1/config/app-version` | None | Public | Remote config & forced app update checks | 120 / min |

---

## 5. Admin-to-Mobile App Synchronization Pipelines

Administrative actions directly alter mobile customer interactions. When an administrator pauses a product due to stockouts, modifies pricing, quotes a custom cake, or assigns a delivery rider, state must propagate reliably to active mobile users without stale cache inconsistencies.

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Store Manager
    participant AdminAPI as /api/admin/*
    participant DB as Neon PostgreSQL
    participant Cache as Server Memory Cache
    participant FCM as Firebase Cloud Messaging
    actor Customer as Customer Mobile App
    actor Rider as Rider Mobile App

    Note over Admin,AdminAPI: Scenario 1: Immediate Product Pause
    Admin->>AdminAPI: PUT /admin/products/42 { isActive: false }
    AdminAPI->>DB: UPDATE products SET is_active = false
    AdminAPI->>Cache: invalidateProductCache()
    AdminAPI-->>Admin: 200 OK (Product Paused)
    Customer->>Cache: GET /api/v1/products (SWR / Next Poll)
    Cache-->>Customer: Product 42 absent / marked Sold Out

    Note over Admin,AdminAPI: Scenario 2: Custom Cake Quote Ready
    Admin->>AdminAPI: POST /admin/custom-cakes/901/quote { price: 2450.00 }
    AdminAPI->>DB: UPDATE custom_cake_requests SET quoted_price = 2450.00
    AdminAPI->>FCM: Send High-Priority Push Notification
    FCM-->>Customer: Notification: "Your Custom Cake Quote is Ready! ₹2,450"
    Customer->>Customer: Opens app://custom-cake/901 -> One-Tap Checkout

    Note over Admin,AdminAPI: Scenario 3: Order Dispatched to Courier
    Admin->>AdminAPI: PUT /admin/orders { orderId, deliveryPartnerName: "Karthik", status: "OUT_FOR_DELIVERY" }
    AdminAPI->>DB: UPDATE orders (assigned_at, delivery_otp = '4821')
    AdminAPI->>FCM: Push to Rider & Customer
    FCM-->>Rider: "New Order Assigned: ORD-781 (Slot: 4-7 PM)"
    FCM-->>Customer: "Cake Out for Delivery! Share OTP 4821 with Rider"
```

### 5.1 Real-Time Synchronization Patterns

1. **In-Flight Checkout Interception (Pessimistic Consistency)**:
   - If an item's price is edited or paused while it sits in a customer's mobile cart, the mobile app cannot force the old price.
   - When the user taps "Proceed to Checkout", `/api/v1/cart/price` re-verifies all variant IDs against the live database with `isAvailable = true`.
   - If a discrepancy occurs, the server responds with `409 Conflict` and code `PRICE_MISMATCH` or `PRODUCT_UNAVAILABLE`, prompting the mobile cart to synchronize cleanly.

2. **Event-Driven Cache Invalidation**:
   - Storefront catalog reads hit an in-memory cache with a 60-second TTL to handle heavy traffic.
   - Any administrative write (`POST /admin/products`, `PUT /admin/products/[id]`, `DELETE /admin/products/[id]`) immediately calls `invalidateProductCache()`.
   - The subsequent mobile polling query pulls fresh data directly from PostgreSQL.

3. **Background Silent Push Sync (`content_available: true`)**:
   - For order status changes (e.g. `PREPARING` $\rightarrow$ `OUT_FOR_DELIVERY`), the backend sends an FCM silent data notification.
   - The mobile application wakes in the background, updates local SQLite / state, and re-renders the order status timeline without requiring manual user pull-to-refresh.

---

## 6. Comprehensive A-to-Z JSON Schemas & Data Contracts

### 6.1 Authentication & Profile Contracts

#### `POST /api/v1/auth/customer/send-otp`
* **Request**:
```json
{
  "phone": "9876543210",
  "appSignature": "a8f3b20c992"
}
```
* **Response `200 OK`**:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "6-digit OTP dispatched to +91 98765 43210.",
  "timestamp": "2026-11-06T14:35:00.000Z",
  "data": {
    "phone": "9876543210",
    "retryAfterSeconds": 60,
    "otpExpiresInSeconds": 300
  }
}
```

---

#### `POST /api/v1/auth/customer/verify-otp`
* **Request**:
```json
{
  "phone": "9876543210",
  "otp": "482109",
  "deviceInfo": {
    "deviceId": "550e8400-e29b-41d4-a716-446655440000",
    "platform": "ANDROID",
    "model": "Pixel 8 Pro",
    "osVersion": "14.0",
    "fcmToken": "fKz7...fcm_device_token...8Qx"
  }
}
```
* **Response `200 OK`**:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Authentication successful.",
  "timestamp": "2026-11-06T14:36:12.000Z",
  "data": {
    "tokenType": "Bearer",
    "accessToken": "eyJhbGciOiJIUzI1NiIsIn...",
    "accessTokenExpiresIn": 900,
    "refreshToken": "rf_7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d",
    "refreshTokenExpiresIn": 2592000,
    "user": {
      "id": "142",
      "fullName": "Sarah Jenkins",
      "phone": "9876543210",
      "email": "sarah.jenkins@example.com",
      "role": "CUSTOMER",
      "isActive": true,
      "savedAddresses": [
        {
          "id": "addr_1",
          "tag": "Home",
          "street": "Flat 402, Royal Palms, Main Road",
          "city": "Aranthangi",
          "pincode": "614616",
          "state": "Tamil Nadu",
          "isDefault": true
        }
      ]
    }
  }
}
```

---

#### `POST /api/v1/auth/rider/login`
* **Request**:
```json
{
  "identifier": "rider.karthik@lollipop.in",
  "password": "RiderSecretKey2026!",
  "deviceId": "e7b0a821-3312-4c6e-8211-1029384756ab"
}
```
* **Response `200 OK`**:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Welcome back, Karthik!",
  "timestamp": "2026-11-06T14:40:00.000Z",
  "data": {
    "tokenType": "Bearer",
    "accessToken": "eyJhbGciOiJIUzI1NiIsIn...",
    "accessTokenExpiresIn": 28800,
    "refreshToken": "rf_rider_992147abcdef88",
    "user": {
      "id": "12",
      "fullName": "Karthik R.",
      "phone": "9876500001",
      "email": "rider.karthik@lollipop.in",
      "role": "RIDER",
      "activeShift": true
    }
  }
}
```

---

### 6.2 Catalog & Product Discovery Contracts

#### `GET /api/v1/products`
* **Query Parameters**:
  - `category` (optional, string): e.g. `cakes`, `snacks`, `bento-cake`, `wedding-cakes`.
  - `dietary` (optional, string): `eggless` or `all`.
  - `search` (optional, string): keyword query.
* **Response `200 OK`**:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Products retrieved successfully.",
  "timestamp": "2026-11-06T14:45:00.000Z",
  "data": {
    "count": 2,
    "products": [
      {
        "id": "belgian-dark-chocolate-truffle",
        "slug": "belgian-dark-chocolate-truffle",
        "productCode": "CK-TRF-001",
        "name": "Belgian Dark Chocolate Truffle Cake",
        "category": "cakes",
        "categoryName": "Signature Truffles",
        "description": "Rich Belgian dark chocolate ganache layered with silky cocoa sponge.",
        "image": "https://images.lollipopcakeshop.in/products/belgian-truffle.webp",
        "badge": "Bestseller",
        "rating": 4.95,
        "reviewCount": 42,
        "egglessAvailable": true,
        "minPrice": 550.00,
        "variants": [
          {
            "id": "101",
            "weight": "0.5kg",
            "weightValue": 0.500,
            "weightUnit": "kg",
            "price": 550.00,
            "originalPrice": 550.00,
            "isEggless": true,
            "isAvailable": true,
            "serves": "4-6 slices",
            "offer": null
          },
          {
            "id": "102",
            "weight": "1kg",
            "weightValue": 1.000,
            "weightUnit": "kg",
            "price": 950.00,
            "originalPrice": 950.00,
            "isEggless": true,
            "isAvailable": true,
            "serves": "8-10 slices",
            "offer": "1/2kg Free with 1kg Egg variant"
          }
        ]
      },
      {
        "id": "red-velvet-cream-cheese",
        "slug": "red-velvet-cream-cheese",
        "productCode": "CK-RV-002",
        "name": "Red Velvet Cream Cheese Cake",
        "category": "cakes",
        "categoryName": "Classic Velvets",
        "description": "Crimson cocoa sponge paired with authentic Philadelphia cream cheese frosting.",
        "image": "https://images.lollipopcakeshop.in/products/red-velvet.webp",
        "badge": "Trending",
        "rating": 4.88,
        "reviewCount": 38,
        "egglessAvailable": true,
        "minPrice": 600.00,
        "variants": [
          {
            "id": "201",
            "weight": "0.5kg",
            "weightValue": 0.500,
            "weightUnit": "kg",
            "price": 600.00,
            "originalPrice": 600.00,
            "isEggless": true,
            "isAvailable": true,
            "serves": "4-6 slices",
            "offer": null
          }
        ]
      }
    ]
  }
}
```

---

### 6.3 Custom Cake Studio Contracts

#### `POST /api/v1/custom-cakes/inquire`
Supports `multipart/form-data` with customer reference images stored in Cloudflare R2.
* **Form-Data Fields**:
  - `customerName`: string
  - `customerPhone`: string
  - `customerEmail`: string
  - `customType`: string (`CUSTOMIZED` | `WEDDING` | `BENTO` | `FIRST_BIRTHDAY` | `DREAM_CAKE`)
  - `flavorPreference`: string (e.g. `Belgian Dark Truffle`)
  - `tierOrWeight`: string (e.g. `2 Tiers / 3kg`)
  - `isEggless`: boolean (`true` / `false`)
  - `cakeMessage`: string (e.g. `Happy 25th Anniversary Mom & Dad`)
  - `requestedDate`: string (`YYYY-MM-DD`)
  - `requestedTimeSlot`: string (`04:00 PM - 07:00 PM`)
  - `description`: string (e.g. `Pastel peach floral theme with golden macaron toppings`)
  - `referenceImage`: File (Binary image, max 5MB, `.jpg`, `.png`, `.webp`)
* **Response `201 Created`**:
```json
{
  "success": true,
  "statusCode": 201,
  "message": "Custom cake inquiry submitted successfully. Our pastry chefs will quote within 2 hours.",
  "timestamp": "2026-11-06T14:50:00.000Z",
  "data": {
    "inquiryId": "CC-20261106-904",
    "status": "PENDING_QUOTE",
    "customer": {
      "name": "Sarah Jenkins",
      "phone": "9876543210"
    },
    "details": {
      "customType": "WEDDING",
      "flavorPreference": "Belgian Dark Truffle",
      "tierOrWeight": "2 Tiers / 3kg",
      "isEggless": true,
      "referenceImageUrl": "https://images.lollipopcakeshop.in/custom-cakes/ref_cc_904_sarah.webp"
    },
    "requestedSchedule": {
      "date": "2026-11-15",
      "timeSlot": "04:00 PM - 07:00 PM"
    }
  }
}
```

---

### 6.4 Authoritative Cart Pricing & Availability Calculation

#### `POST /api/v1/cart/price`
* **Request**:
```json
{
  "items": [
    {
      "productId": "belgian-dark-chocolate-truffle",
      "weight": "1kg",
      "quantity": 1,
      "eggPreference": "eggless",
      "cakeMessage": "Happy Birthday Sarah!"
    }
  ],
  "deliveryPincode": "614616",
  "schedule": {
    "date": "2026-11-08",
    "timeSlot": "04:00 PM - 07:00 PM"
  }
}
```
* **Response `200 OK`**:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Cart pricing calculated authoritatively.",
  "timestamp": "2026-11-06T14:55:00.000Z",
  "data": {
    "items": [
      {
        "productId": "belgian-dark-chocolate-truffle",
        "productName": "Belgian Dark Chocolate Truffle Cake",
        "weight": "1kg",
        "eggPreference": "eggless",
        "quantity": 1,
        "unitPrice": 950.00,
        "lineTotal": 950.00,
        "cakeMessage": "Happy Birthday Sarah!",
        "offerApplied": "1/2kg Free with 1kg Egg variant"
      }
    ],
    "breakdown": {
      "subtotal": 950.00,
      "sgst": 23.75,
      "cgst": 23.75,
      "taxTotal": 47.50,
      "taxRate": "5.0%",
      "deliveryFee": 0.00,
      "discountAmount": 0.00,
      "totalAmount": 997.50,
      "totalAmountPaise": 99750
    },
    "eligibility": {
      "minOrderMet": true,
      "codAvailable": false,
      "codReason": "Cash on Delivery requires a minimum subtotal of ₹1,000. Add ₹50 more to enable COD.",
      "slotAvailable": true,
      "slotCapacityRemaining": 18
    }
  }
}
```

---

### 6.5 Native Razorpay SDK Payment Contracts

#### `POST /api/v1/razorpay/create-order`
Initiates an order record in PostgreSQL in `PENDING` state and provisions a Razorpay Order ID.
* **Request**:
```json
{
  "items": [
    {
      "productId": "belgian-dark-chocolate-truffle",
      "weight": "1kg",
      "quantity": 1,
      "eggPreference": "eggless",
      "cakeMessage": "Happy Birthday Sarah!"
    }
  ],
  "customer": {
    "fullName": "Sarah Jenkins",
    "phone": "9876543210",
    "email": "sarah.jenkins@example.com"
  },
  "address": {
    "street": "Flat 402, Royal Palms, Main Road",
    "city": "Aranthangi",
    "pincode": "614616",
    "state": "Tamil Nadu"
  },
  "schedule": {
    "date": "2026-11-08",
    "timeSlot": "04:00 PM - 07:00 PM"
  },
  "specialInstructions": "Call when at the gate; handle with care."
}
```
* **Response `200 OK`**:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Razorpay order initiated successfully.",
  "timestamp": "2026-11-06T14:58:00.000Z",
  "data": {
    "orderId": "ORD-20261106-9124",
    "razorpayOrderId": "order_RNv2j8G9K1",
    "amountPaise": 99750,
    "currency": "INR",
    "keyId": "rzp_live_abc123456789",
    "sdkOptions": {
      "name": "Lollipop Cake Shop",
      "description": "Order #ORD-20261106-9124",
      "image": "https://www.lollipopcakeshop.in/icon.png",
      "themeColor": "#FF3366",
      "prefill": {
        "name": "Sarah Jenkins",
        "email": "sarah.jenkins@example.com",
        "contact": "9876543210"
      },
      "modal": {
        "confirm_close": true
      }
    }
  }
}
```

---

#### `POST /api/v1/razorpay/verify-payment`
Verifies the cryptographic HMAC-SHA256 signature using `crypto.timingSafeEqual` and commits the payment.
* **Request**:
```json
{
  "orderId": "ORD-20261106-9124",
  "razorpay_order_id": "order_RNv2j8G9K1",
  "razorpay_payment_id": "pay_RNv3x4L7P2",
  "razorpay_signature": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
}
```
* **Response `200 OK`**:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Payment verified and order confirmed successfully.",
  "timestamp": "2026-11-06T15:00:00.000Z",
  "data": {
    "orderId": "ORD-20261106-9124",
    "orderStatus": "CONFIRMED",
    "paymentStatus": "PAID",
    "paymentMethod": "RAZORPAY",
    "transactionId": "pay_RNv3x4L7P2",
    "deliveryOtp": "4821",
    "receiptUrl": "https://www.lollipopcakeshop.in/api/v1/orders/ORD-20261106-9124/invoice"
  }
}
```

---

### 6.6 Order Tracking & Customer History

#### `GET /api/v1/orders/[orderNumber]/track`
* **Response `200 OK`**:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Live order tracking details retrieved.",
  "timestamp": "2026-11-06T15:10:00.000Z",
  "data": {
    "orderNumber": "ORD-20261106-9124",
    "status": "OUT_FOR_DELIVERY",
    "deliveryOtp": "4821",
    "customer": {
      "fullName": "Sarah Jenkins",
      "maskedPhone": "98765*****"
    },
    "deliveryAddress": {
      "street": "Flat 402, Royal Palms, Main Road",
      "city": "Aranthangi",
      "pincode": "614616"
    },
    "schedule": {
      "date": "2026-11-08",
      "timeSlot": "04:00 PM - 07:00 PM"
    },
    "payment": {
      "method": "RAZORPAY",
      "status": "PAID",
      "amountToCollect": 0.00
    },
    "courier": {
      "name": "Karthik R.",
      "phone": "+91 98765 00001",
      "currentLocation": {
        "latitude": 10.1632,
        "longitude": 78.9974,
        "lastUpdated": "2026-11-06T15:09:40.000Z"
      }
    },
    "timeline": [
      {
        "status": "CONFIRMED",
        "label": "Order Confirmed",
        "description": "Bakery has accepted your order.",
        "timestamp": "2026-11-06T15:00:00.000Z",
        "completed": true
      },
      {
        "status": "PREPARING",
        "label": "Baking & Decorating",
        "description": "Master chefs are decorating your cake.",
        "timestamp": "2026-11-06T15:20:00.000Z",
        "completed": true
      },
      {
        "status": "OUT_FOR_DELIVERY",
        "label": "Out for Handcrafted Delivery",
        "description": "Cake is carefully secured in courier vehicle.",
        "timestamp": "2026-11-06T16:15:00.000Z",
        "completed": true
      },
      {
        "status": "DELIVERED",
        "label": "Delivered",
        "description": "Handed over safely at your doorstep.",
        "timestamp": null,
        "completed": false
      }
    ]
  }
}
```

---

### 6.7 Delivery Rider Mobile Logistics Contracts

#### `GET /api/v1/delivery/orders`
Retrieves manifest of assigned orders for the logged-in courier.
* **Headers**: `Authorization: Bearer <rider_jwt_token>`
* **Response `200 OK`**:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Assigned delivery manifest retrieved.",
  "timestamp": "2026-11-06T15:30:00.000Z",
  "data": {
    "totalAssigned": 1,
    "totalPendingCash": 0.00,
    "orders": [
      {
        "id": "ORD-20261106-9124",
        "dbId": "428",
        "orderNumber": "ORD-20261106-9124",
        "status": "OUT_FOR_DELIVERY",
        "customer": {
          "fullName": "Sarah Jenkins",
          "phone": "9876543210"
        },
        "address": {
          "street": "Flat 402, Royal Palms, Main Road",
          "city": "Aranthangi",
          "pincode": "614616",
          "state": "Tamil Nadu",
          "landmark": "Opposite City Park Gate 2",
          "mapsUrl": "https://www.google.com/maps/search/?api=1&query=Flat+402%2C+Royal+Palms%2C+Aranthangi%2C+614616"
        },
        "schedule": {
          "date": "2026-11-08",
          "timeSlot": "04:00 PM - 07:00 PM",
          "notes": "Handle with care. Flat 402."
        },
        "payment": {
          "method": "RAZORPAY",
          "status": "PAID",
          "isPrepaid": true,
          "amountToCollect": 0.00
        },
        "fragileHandlingInstructions": [
          "Keep level at all times (Do NOT tilt)",
          "Maintain air-conditioned cabin temperature (< 22°C)",
          "Do not place heavier luggage on top"
        ],
        "hasEgglessItems": true,
        "itemCount": 1,
        "items": [
          {
            "id": "item_1",
            "name": "Belgian Dark Chocolate Truffle Cake",
            "variant": "1kg",
            "isEggless": true,
            "quantity": 1,
            "cakeMessage": "Happy Birthday Sarah!",
            "offer": "1/2kg Free with 1kg Egg variant"
          }
        ]
      }
    ]
  }
}
```

---

#### `POST /api/v1/delivery/orders/[id]/deliver`
Doorstep verification endpoint. Handover requires customer's 4-digit OTP.
* **Headers**:
  - `Authorization: Bearer <rider_jwt_token>`
  - `X-Signature: <hmac_signature>`
* **Request**:
```json
{
  "otp": "4821",
  "cashCollected": 0.00,
  "gpsLocation": {
    "latitude": 10.1633,
    "longitude": 78.9976,
    "accuracyMeters": 5.2
  },
  "bypassOtp": false,
  "bypassReason": null
}
```
* **Response `200 OK`**:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Order successfully verified and marked DELIVERED.",
  "timestamp": "2026-11-06T15:45:00.000Z",
  "data": {
    "orderNumber": "ORD-20261106-9124",
    "status": "DELIVERED",
    "paymentStatus": "PAID",
    "deliveredAt": "2026-11-06T15:45:00.000Z",
    "deliveryOtpVerified": true,
    "cashReconciliation": {
      "required": 0.00,
      "collected": 0.00,
      "status": "SETTLED"
    }
  }
}
```

---

### 6.8 Push Notification Payload Specifications (FCM / APNs)

Push notifications are orchestrated via **Firebase Cloud Messaging (FCM HTTP v1 API)** with APNs bridges for iOS.

#### 6.8.1 High-Priority Display Notification (Doorstep OTP Dispatch)
```json
{
  "message": {
    "token": "fKz7...customer_fcm_token...8Qx",
    "notification": {
      "title": "Your Cake is Out for Delivery! 🚗🎂",
      "body": "Courier Karthik is on the way. Share OTP 4821 at your doorstep."
    },
    "data": {
      "click_action": "FLUTTER_NOTIFICATION_CLICK",
      "type": "ORDER_OUT_FOR_DELIVERY",
      "orderNumber": "ORD-20261106-9124",
      "deliveryOtp": "4821",
      "courierName": "Karthik R.",
      "courierPhone": "+919876500001",
      "route": "/orders/track/ORD-20261106-9124"
    },
    "android": {
      "priority": "high",
      "notification": {
        "channel_id": "lollipop_deliveries",
        "icon": "ic_notification_cake",
        "color": "#FF3366",
        "sound": "cake_bell.mp3"
      }
    },
    "apns": {
      "payload": {
        "aps": {
          "alert": {
            "title": "Your Cake is Out for Delivery! 🚗🎂",
            "body": "Courier Karthik is on the way. Share OTP 4821 at your doorstep."
          },
          "sound": "cake_bell.caf",
          "badge": 1
        }
      }
    }
  }
}
```

#### 6.8.2 Silent Background Data Sync Notification
Wakes up the mobile app to sync local databases without ringing the user's phone.
```json
{
  "message": {
    "token": "fKz7...customer_fcm_token...8Qx",
    "data": {
      "type": "SILENT_ORDER_SYNC",
      "orderNumber": "ORD-20261106-9124",
      "status": "PREPARING"
    },
    "android": {
      "priority": "normal"
    },
    "apns": {
      "payload": {
        "aps": {
          "content-available": 1
        }
      }
    }
  }
}
```

---

## 7. Mobile Offline Resilience, Sync Queue & Error Catalog

### 7.1 Rider Offline Delivery Handover Queue

Cake delivery couriers frequently enter basement parking, high-rise buildings, or rural outskirts with zero cellular connectivity. The mobile app implements an offline completion queue:

```mermaid
sequenceDiagram
    autonumber
    actor Rider as Rider App (Offline)
    participant LocalDB as Local SQLite / WatermelonDB
    actor Customer as Customer
    participant Server as App Backend (/delivery/sync-queue)

    Note over Rider: Courier arrives at basement (No 4G/5G)
    Rider->>Customer: Requests 4-Digit Handover OTP
    Customer-->>Rider: Gives "4821"
    Rider->>Rider: App verifies local hash: SHA256(otp + salt)
    Rider->>LocalDB: Store { orderId, otp, timestamp, gps, signedProof }
    Rider-->>Customer: Shows "Delivery Confirmed (Offline Cached)"

    Note over Rider: Courier leaves basement, 4G reconnected
    Rider->>Server: POST /delivery/sync-queue [Array of offline handovers]
    Note over Server: Atomic execution of batch completions
    Server-->>Rider: 200 OK { syncedOrders: ["ORD-9124"], failed: [] }
    Server->>Customer: Trigger asynchronous SMS/Email Delivery Receipt
```

#### Offline Sync Payload (`POST /api/v1/delivery/sync-queue`)
```json
{
  "batchId": "batch_99214_karthik",
  "handovers": [
    {
      "orderNumber": "ORD-20261106-9124",
      "otp": "4821",
      "cashCollected": 0.00,
      "offlineCompletedAt": "2026-11-06T15:42:10.000Z",
      "latitude": 10.1633,
      "longitude": 78.9976,
      "clientSignature": "9f83ab...sha256_proof..."
    }
  ]
}
```

---

### 7.2 Remote Configuration & Forced App Update Contract

To guarantee backward compatibility when backend database schemas or APIs are modified, mobile clients check remote configuration on app launch:

#### `GET /api/v1/config/app-version?platform=android&currentVersion=2.1.0`
* **Response `200 OK`**:
```json
{
  "success": true,
  "statusCode": 200,
  "data": {
    "forceUpdate": false,
    "minimumSupportedVersion": "2.0.0",
    "latestVersion": "2.4.0",
    "storeUrl": "https://play.google.com/store/apps/details?id=in.lollipopcakeshop.app",
    "updateMessage": "A sweeter experience is ready! Update for smoother live tracking and new artisan cakes.",
    "features": {
      "customCakeStudioEnabled": true,
      "codPaymentEnabled": true,
      "maintenanceMode": false
    }
  }
}
```

---

### 7.3 Master Error Code Reference Catalog

| Error Code | HTTP Status | Root Cause | Mobile UI / App Handling Action |
| :--- | :--- | :--- | :--- |
| `EMPTY_CART` | 400 | Cart array contains zero items or is missing. | Display empty cart state; redirect to catalog. |
| `INVALID_QUANTITY` | 400 | Item quantity is $\le 0$, non-integer, or exceeds 50. | Reset quantity picker in UI to 1. |
| `PRODUCT_NOT_FOUND` | 404 | Product or variant has been deleted or paused. | Alert user: "Item no longer available"; refresh cart. |
| `PRICE_MISMATCH` | 409 | Catalog price changed while item was in cart. | Highlight updated price; ask user to re-confirm. |
| `SLOT_CAPACITY_EXCEEDED`| 400 | Kitchen capacity ceiling (30 orders/slot) reached. | Open date/slot picker; prompt user for adjacent window. |
| `MIN_ORDER_NOT_MET` | 400 | Order subtotal is below ₹300 minimum threshold. | Display banner: "Add ₹X more to reach ₹300 minimum". |
| `COD_THRESHOLD_NOT_MET`| 400 | COD selected for subtotal below ₹1,000. | Auto-switch payment toggle to Razorpay (Online). |
| `SIGNATURE_INVALID` | 400 | Razorpay or HMAC request signature mismatch. | Display payment failed dialogue; do not confirm order. |
| `OTP_INVALID` | 400 | Entered OTP does not match server delivery OTP. | Highlight red box in Rider app: "Invalid 4-Digit OTP". |
| `UNAUTHORIZED` | 401 | Expired access token or missing Bearer header. | Trigger token refresh interceptor; re-authenticate if failed. |
| `FORBIDDEN` | 403 | Authenticated role lacks permission for endpoint. | Display access denied message; log out if role mismatch. |
| `RATE_LIMITED` | 429 | Sliding-window threshold exceeded. | Read `Retry-After` header; disable action button with countdown timer. |
| `FORCE_UPDATE_REQUIRED`| 426 | App binary version is below minimum supported. | Display un-dismissible modal directing to App/Play Store. |
| `INTERNAL_ERROR` | 500 | Unhandled database or external service failure. | Display retry prompt; record `trackingId` for support. |

---

## 8. Client Developer Implementation Guide

### 8.1 Network Client Interceptor (Dart / Flutter Example)

```dart
import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class ApiClient {
  static final Dio _dio = Dio(BaseOptions(
    baseUrl: 'https://www.lollipopcakeshop.in/api/v1',
    connectTimeout: const Duration(seconds: 10),
    receiveTimeout: const Duration(seconds: 15),
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
  ));

  static const _storage = FlutterSecureStorage();

  static void initialize() {
    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          // Attach Bearer Access Token
          final token = await _storage.read(key: 'jwt_access_token');
          if (token != null) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          return handler.next(options);
        },
        onError: (DioException error, handler) async {
          // Automatic 401 Token Refresh Interceptor
          if (error.response?.statusCode == 401) {
            final refreshToken = await _storage.read(key: 'jwt_refresh_token');
            if (refreshToken != null) {
              try {
                final refreshResponse = await _dio.post(
                  '/auth/refresh',
                  data: {'refreshToken': refreshToken},
                );
                
                final newAccessToken = refreshResponse.data['data']['accessToken'];
                final newRefreshToken = refreshResponse.data['data']['refreshToken'];

                await _storage.write(key: 'jwt_access_token', value: newAccessToken);
                await _storage.write(key: 'jwt_refresh_token', value: newRefreshToken);

                // Retry original failed request
                error.requestOptions.headers['Authorization'] = 'Bearer $newAccessToken';
                final retryResponse = await _dio.fetch(error.requestOptions);
                return handler.resolve(retryResponse);
              } catch (refreshErr) {
                // Refresh failed: wipe storage and redirect to login
                await _storage.deleteAll();
              }
            }
          }
          return handler.next(error);
        },
      ),
    );
  }

  static Dio get client => _dio;
}
```

---

### 8.2 Native Razorpay Checkout Invocation (React Native Example)

```typescript
import RazorpayCheckout from 'react-native-razorpay';
import { apiClient } from './apiClient';

export async function processRazorpayCheckout(cartPayload: any) {
  try {
    // 1. Authoritative order initiation on Next.js backend
    const initRes = await apiClient.post('/razorpay/create-order', cartPayload);
    const orderData = initRes.data.data;

    // 2. Open Native Razorpay Modal
    const options = {
      key: orderData.keyId,
      amount: orderData.amountPaise,
      currency: orderData.currency,
      name: 'Lollipop Cake Shop',
      description: `Order #${orderData.orderId}`,
      image: 'https://www.lollipopcakeshop.in/icon.png',
      order_id: orderData.razorpayOrderId,
      prefill: orderData.sdkOptions.prefill,
      theme: { color: '#FF3366' },
    };

    const rzpResponse = await RazorpayCheckout.open(options);

    // 3. Cryptographic signature verification on backend
    const verifyRes = await apiClient.post('/razorpay/verify-payment', {
      orderId: orderData.orderId,
      razorpay_order_id: rzpResponse.razorpay_order_id,
      razorpay_payment_id: rzpResponse.razorpay_payment_id,
      razorpay_signature: rzpResponse.razorpay_signature,
    });

    return verifyRes.data;
  } catch (error: any) {
    if (error.code === 2) {
      console.log('Payment modal dismissed by user.');
    } else {
      console.error('Payment verification failed:', error);
    }
    throw error;
  }
}
```

---

## 9. Deployment & Pre-Flight Release Checklist

Prior to releasing mobile builds to the Apple App Store or Google Play Store, verify each security and architectural control:

- [ ] **SSL Pinning**: Ensure SPKI certificate hashes are embedded and validated on production domains (`lollipopcakeshop.in`, `images.lollipopcakeshop.in`).
- [ ] **Hardcoded Secrets Check**: Verify that `RAZORPAY_KEY_SECRET`, `DATABASE_URL`, and `JWT_SECRET` are strictly absent from mobile client builds; only public keys (`keyId`) may be sent to the client.
- [ ] **Storage Security**: Confirm that JWT tokens and refresh tokens are stored strictly within the iOS Keychain and Android Keystore (`EncryptedSharedPreferences`). Plain `AsyncStorage` or unencrypted `SharedPreferences` are strictly forbidden.
- [ ] **Doorstep Verification**: Test that orders cannot transition to `DELIVERED` without a matching 4-digit OTP matching the database record.
- [ ] **Authoritative Pricing**: Test that modifying cart prices via proxy tools (Charles / Burp) is rejected by the authoritative backend pricing engine.
- [ ] **Slot Capacity Enforcement**: Assert that placing order #31 on a saturated delivery slot triggers `SLOT_CAPACITY_EXCEEDED` and halts checkout.
- [ ] **Rider GPS Accuracy**: Assert that rider doorstep submissions verify GPS timestamps within 500 meters of the delivery address.
- [ ] **Push Notification Testing**: Validate that both FCM high-priority display banners and silent background sync payloads operate properly across iOS and Android background states.

---
*End of Specification Document • Maintained by Lollipop Engineering Architecture Team*
