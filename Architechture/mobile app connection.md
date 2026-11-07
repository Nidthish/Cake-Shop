# Mobile Application Integration Architecture

## 1. Executive Summary & Mobile Strategy

This document specifies the technical architecture, authentication protocols, and RESTful API contracts required to connect native or cross-platform mobile applications (Flutter, React Native, Swift, Kotlin) to the cake-commerce backend.

The platform supports two distinct mobile applications:
1. **Customer Experience App**: High-fidelity browsing, custom cake designer, native Razorpay payment SDK integration, push notifications, and live order tracking.
2. **Delivery Fleet / Rider App**: Dedicated courier tooling designed specifically for fragile, temperature-sensitive cake transport, route mapping, Cash on Delivery (COD) cash reconciliation, and doorstep 4-digit OTP handover verification.

---

## 2. Communication Protocol & Authentication Architecture

### 2.1 Transport & Data Conventions
- **Base URL**: `https://api.artisanbakery.com/api/v1`
- **Transport**: HTTPS with TLS 1.3 encryption.
- **Content-Type**: `application/json` (Multipart form-data for cake reference uploads).
- **Date Formatting**: ISO 8601 UTC strings (`2026-10-29T14:30:00.000Z`).
- **Monetary Units**: Expressed in standard Indian Rupees (`DECIMAL(10, 2)` or integer paise for Razorpay SDK).

### 2.2 JWT Bearer Token Architecture
Unlike web browsers that use HTTP-only cookies, mobile clients authenticate via standard RFC 6750 Bearer Tokens stored securely in the device's hardware keychain (**iOS Keychain** or **Android Keystore**).

```mermaid
sequenceDiagram
    autonumber
    actor User as Mobile App
    participant AuthAPI as /api/v1/auth
    participant SMS as SMS Gateway
    participant DB as PostgreSQL

    User->>AuthAPI: POST /auth/request-otp { phone: "+919876543210" }
    AuthAPI->>SMS: Generate & Send 6-digit OTP
    SMS-->>User: SMS: "Your login code is 829104"
    User->>AuthAPI: POST /auth/verify-otp { phone: "+919876543210", otp: "829104" }
    AuthAPI->>DB: Upsert User Record
    AuthAPI-->>User: 200 OK { accessToken, refreshToken, user: { id, name, role } }
    Note over User: Stores tokens in iOS Keychain / Android Keystore
```

#### Token Claims & Lifecycles
- **Access Token**: Short-lived (15 minutes). Sent in every request:
  `Authorization: Bearer <accessToken>`
- **Refresh Token**: Long-lived (30 days), rotatable. Used with `/api/v1/auth/refresh`.

---

## 3. Customer Mobile App API Contracts

### 3.1 Catalog & Product Discovery
- **`GET /api/v1/products`**
  - **Query Parameters**:
    - `category`: Filter by category slug (e.g., `cheesecakes`).
    - `isEggless`: Boolean toggle (`true`/`false`).
    - `search`: Keyword string.
    - `page`, `limit`: Pagination parameters.
  - **Response Payload**:
    ```json
    {
      "success": true,
      "data": [
        {
          "id": "prod_a1b2c3d4",
          "slug": "belgian-dark-chocolate-truffle",
          "title": "Belgian Dark Chocolate Truffle Cake",
          "category": "Signature Cakes",
          "basePrice": 850.00,
          "hasEgglessOption": true,
          "prepTimeHours": 4,
          "isAvailable": true,
          "thumbnailUrl": "https://cdn.artisanbakery.com/products/truffle.webp",
          "activeOffer": {
            "discountPercentage": 10.00,
            "discountedPrice": 765.00
          },
          "variants": [
            { "id": "var_1", "weightLabel": "500g", "price": 850.00, "isEggless": false },
            { "id": "var_2", "weightLabel": "500g", "price": 850.00, "isEggless": true },
            { "id": "var_3", "weightLabel": "1kg", "price": 1600.00, "isEggless": false }
          ]
        }
      ],
      "meta": { "total": 42, "page": 1, "totalPages": 5 }
    }
    ```

### 3.2 Native Checkout & Razorpay Mobile SDK
Mobile apps utilize native Razorpay SDKs (`react-native-razorpay` or `razorpay-flutter`) for optimal conversion and native UPI intent flows (Google Pay, PhonePe, Paytm).

```mermaid
sequenceDiagram
    autonumber
    actor Customer as Customer App
    participant Server as App Backend
    participant RZP as Razorpay Native SDK

    Customer->>Server: POST /checkout/initiate (items, slot, address)
    Note over Server: Authoritative pricing & slot check
    Server-->>Customer: 200 OK { orderNumber, razorpayOrderId, amount: 85000, keyId }
    Customer->>RZP: Open Native Checkout Modal (order_id, key, amount)
    Customer->>RZP: Completes UPI / Card Payment
    RZP-->>Customer: Returns { razorpay_payment_id, razorpay_signature }
    Customer->>Server: POST /checkout/verify (paymentId, orderId, signature)
    Note over Server: HMAC verification & atomic order commit
    Server-->>Customer: 200 OK { status: "CONFIRMED", orderNumber: "ORD-20261029-781" }
```

### 3.3 Live Order Tracking Endpoint
- **`GET /api/v1/orders/:orderNumber/track`**
  - **Headers**: `Authorization: Bearer <token>`
  - **Response Payload**:
    ```json
    {
      "success": true,
      "order": {
        "orderNumber": "ORD-20261029-781",
        "status": "OUT_FOR_DELIVERY",
        "deliveryDate": "2026-10-29",
        "timeWindow": "02:00 PM - 06:00 PM",
        "deliveryOtp": "4821",
        "rider": {
          "name": "Karthik R.",
          "phone": "+919876500000"
        },
        "timeline": [
          { "status": "CONFIRMED", "timestamp": "2026-10-29T09:15:00Z" },
          { "status": "BAKING", "timestamp": "2026-10-29T10:30:00Z" },
          { "status": "READY_FOR_PICKUP", "timestamp": "2026-10-29T13:00:00Z" },
          { "status": "OUT_FOR_DELIVERY", "timestamp": "2026-10-29T14:15:00Z" }
        ]
      }
    }
    ```

---

## 4. Delivery Rider Mobile Application

Cake delivery entails unique operational risks compared to standard parcel logistics: cakes cannot be tilted, must stay refrigerated, and must be delivered within exact party time windows.

### 4.1 Rider Authentication & Assigned Manifest
- **`GET /api/v1/rider/manifest`**
  - **Headers**: `Authorization: Bearer <riderToken>`
  - Returns orders assigned to the logged-in courier for the active shift.
  - Groups items by delivery zone and urgent time windows.

### 4.2 Rider State Machine & Step-by-Step Delivery Action

```mermaid
stateDiagram-v2
    [*] --> ASSIGNED : Kitchen assigns delivery
    ASSIGNED --> PICKED_UP : Rider collects cake from cold room
    PICKED_UP --> OUT_FOR_DELIVERY : Rider starts route (triggers customer SMS)
    OUT_FOR_DELIVERY --> AT_DOORSTEP : Rider arrives at location
    AT_DOORSTEP --> COLLECT_CASH : If COD order, collects exact payment
    COLLECT_CASH --> VERIFY_OTP : Enters customer-provided 4-digit code
    AT_DOORSTEP --> VERIFY_OTP : If Prepaid, directly enters 4-digit code
    VERIFY_OTP --> DELIVERED : OTP matches, transaction completes
    DELIVERED --> [*]
```

### 4.3 Doorstep Verification Contract
- **`POST /api/v1/rider/orders/:orderId/verify-handover`**
  - **Request Body**:
    ```json
    {
      "deliveryOtp": "4821",
      "cashCollected": 650.00,
      "latitude": 12.9716,
      "longitude": 77.5946
    }
    ```
  - **Server Logic**:
    1. Validates rider role (`UserRole === 'RIDER'`).
    2. Compares `deliveryOtp` against `order.delivery_otp`.
    3. If COD, verifies `cashCollected >= order.total_amount` and marks payment captured.
    4. Transitions order status to `DELIVERED`.
    5. Returns confirmation payload:
       ```json
       {
         "success": true,
         "message": "Order successfully verified and marked DELIVERED.",
         "orderNumber": "ORD-20261029-781",
         "deliveredAt": "2026-10-29T15:42:10.000Z"
       }
       ```

---

## 5. Push Notifications (FCM / APNs)

Push notifications are orchestrated via **Firebase Cloud Messaging (FCM)** with APNs bridges for iOS devices:

| Trigger Event | Target App | Notification Title | Body Text | Deep Link Route |
| :--- | :--- | :--- | :--- | :--- |
| **Order Placed** | Customer | Order Confirmed! 🎂 | We've received your order #ORD-781. | `app://orders/ORD-781` |
| **Baking Started** | Customer | In the Oven! 🔥 | Our pastry chefs have started crafting your cake. | `app://orders/ORD-781` |
| **Out for Delivery** | Customer | Your Cake is on the Way! 🚗 | Share OTP **4821** with rider upon delivery. | `app://orders/ORD-781` |
| **New Assignment** | Rider | New Delivery Assigned | Order #ORD-781 ready for pickup (Slot: 2-6 PM). | `rider://orders/ORD-781` |
| **Quote Ready** | Customer | Custom Cake Quote Ready ✨ | Tap to review your custom design quotation. | `app://custom-cake/CC-901` |

---

## 6. Offline Resilience & Sync Strategy

1. **Catalog Offline Caching**:
   - Customer app utilizes local SQLite/WatermelonDB storage.
   - Catalog browsing and cart construction remain functional in poor cellular coverage areas.
2. **Rider Offline Delivery Queue**:
   - If a courier reaches a basement or high-rise apartment with zero connectivity:
   - The app securely caches the OTP submission along with a client cryptographic signature and GPS timestamp.
   - As soon as network connectivity is restored, the mobile app background worker flushes queued handovers to `/api/v1/rider/orders/sync-queue`.
