# Comprehensive API Specification

## 1. API Architecture & Standards

### 1.1 Base Conventions
* **Protocol**: HTTPS / RESTful JSON
* **Base URL**: `/api` (or `/api/v1` for versioned routing)
* **Default Content-Type**: `application/json; charset=utf-8`
* **Character Encoding**: UTF-8
* **Cross-Origin Resource Sharing (CORS)**: Configured with restrictive origins for Admin and Storefront, permissive headers for mobile delivery endpoints (`POST, OPTIONS`).

### 1.2 Authentication & Authorization Mechanisms
* **Customer / Guest**: Anonymous guest checkout supported. Public catalog endpoints require no authentication.
* **Delivery Rider**: `Authorization: Bearer <jwt_token>` header. Token contains `userId`, `email`, `role: "RIDER"`.
* **Admin / Superadmin**: Dual-mode session:
  - Cookie: `admin_token=<jwt_token>` (HttpOnly, Secure in production, SameSite: Strict)
  - Header: `Authorization: Bearer <jwt_token>`

### 1.3 Standard Response Formats

#### Success Envelope
```json
{
  "success": true,
  "data": {},
  "message": "Operation completed successfully."
}
```

#### Error Envelope
```json
{
  "success": false,
  "error": "Human-readable error description.",
  "code": "ERROR_CODE_IDENTIFIER",
  "details": []
}
```

### 1.4 HTTP Status Codes
* `200 OK`: Request succeeded with returned resource.
* `201 Created`: Resource created successfully.
* `204 No Content`: Successful request with no body (e.g. OPTIONS preflight).
* `400 Bad Request`: Validation failure, invalid payload, or violated business rule.
* `401 Unauthorized`: Missing or invalid authentication token.
* `403 Forbidden`: Authenticated identity lacks permission for requested action.
* `404 Not Found`: Resource does not exist.
* `409 Conflict`: Duplicate entry or conflicting state.
* `429 Too Many Requests`: Rate limit threshold exceeded.
* `500 Internal Server Error`: Unhandled server exception.

---

## 2. Master Endpoint Inventory

| Method | Endpoint | Auth Required | Role | Purpose | Rate Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/products` | None | Public | Fetch active catalog with variants and categories | 60/min |
| `GET` | `/api/products/[slug]` | None | Public | Fetch single product detail by slug | 60/min |
| `GET` | `/api/categories` | None | Public | List product categories | 60/min |
| `POST` | `/api/orders/place` | None | Guest/Customer | Place Direct / Cash on Delivery (COD) order | 10/min |
| `POST` | `/api/orders/search` | None | Guest/Customer | Search orders by mobile phone or order number | 20/min |
| `GET` | `/api/orders/[id]` | None | Guest/Customer | Retrieve public order tracking details | 30/min |
| `GET` | `/api/orders/[id]/invoice` | None | Guest/Customer | Generate downloadable/printable order invoice | 20/min |
| `POST` | `/api/razorpay/create-order` | None | Guest/Customer | Recompute price & create Razorpay payment order | 10/min |
| `POST` | `/api/razorpay/verify-payment` | None | Guest/Customer | Verify HMAC-SHA256 signature and confirm order | 10/min |
| `POST` | `/api/razorpay/webhook` | Webhook Secret | Razorpay | Asynchronous payment event webhook handler | 120/min |
| `POST` | `/api/admin/auth/login` | None | Public | Authenticate Admin / Superadmin user | 5/15min |
| `POST` | `/api/admin/auth/logout` | None | Admin | Invalidate admin session & clear cookie | None |
| `GET` | `/api/admin/auth/me` | Cookie/Token | Admin/Superadmin | Get current admin profile and permissions | 60/min |
| `GET` | `/api/admin/orders` | Cookie/Token | Admin/Superadmin | Query orders with date & keyword filters | 60/min |
| `POST` | `/api/admin/orders/cancel` | Cookie/Token | Admin/Superadmin | Cancel order and trigger online refund | 30/min |
| `GET` | `/api/admin/products` | Cookie/Token | Admin/Superadmin | Query full catalog including paused items | 60/min |
| `POST` | `/api/admin/products` | Cookie/Token | Superadmin | Create new product, variants, and offers | 30/min |
| `GET` | `/api/admin/products/[id]` | Cookie/Token | Admin/Superadmin | Fetch product details for editing | 60/min |
| `PUT` | `/api/admin/products/[id]` | Cookie/Token | Admin/Superadmin | Toggle sales (Admin) or full edit (Superadmin) | 30/min |
| `DELETE` | `/api/admin/products/[id]` | Cookie/Token | Superadmin | Delete product, variants, and linked media | 20/min |
| `POST` | `/api/admin/upload-image` | Cookie/Token | Superadmin | Upload product media to Cloudflare R2 / S3 | 20/min |
| `GET` | `/api/admin/users` | Cookie/Token | Superadmin | List internal staff and rider accounts | 30/min |
| `POST` | `/api/delivery/auth/login` | None | Public | Authenticate delivery rider via Phone/Email | 10/15min |
| `GET` | `/api/delivery/auth/me` | Bearer Token | Rider | Get authenticated rider profile | 60/min |
| `GET` | `/api/delivery/orders` | Bearer Token | Rider | List active orders assigned or dispatch-ready | 60/min |
| `GET` | `/api/delivery/orders/[id]` | Bearer Token | Rider | Get delivery details, route address, phone | 60/min |
| `POST` | `/api/delivery/orders/[id]/otp` | Bearer Token | Rider | Trigger delivery OTP dispatch to customer | 5/10min |
| `POST` | `/api/delivery/orders/[id]/deliver` | Bearer Token | Rider | Verify OTP and mark order DELIVERED & PAID | 20/min |
| `POST` | `/api/delivery/orders/[id]/cancel` | Bearer Token | Rider | Mark delivery attempt failed with reason | 20/min |

---

## 3. Detailed Endpoint Contracts

### 3.1 Storefront & Customer Endpoints

#### `GET /api/products`
* **Description**: Returns all active products, hierarchical categories, variants, and promotional flags. Employs 60s in-memory caching.
* **Query Parameters**:
  - `category` (optional, string): Filter by category slug (e.g. `signature-cakes`, `gourmet-pastries`).
  - `dietary` (optional, string): `eggless` or `egg`.
* **Response `200 OK`**:
```json
{
  "success": true,
  "count": 133,
  "products": [
    {
      "id": "1",
      "slug": "belgian-truffle-indulgence",
      "name": "Belgian Dark Truffle Cake",
      "category": "cakes",
      "categoryName": "Signature Truffles",
      "description": "Rich Belgian dark chocolate ganache layered with cocoa sponge.",
      "image": "https://cdn.example.com/products/truffle.webp",
      "badge": "Bestseller",
      "rating": 4.95,
      "reviewCount": 42,
      "egglessAvailable": true,
      "variants": [
        {
          "id": "101",
          "weight": "0.5kg",
          "price": 550.00,
          "isEggless": true,
          "isAvailable": true,
          "serves": "4-6 slices",
          "offer": null
        },
        {
          "id": "102",
          "weight": "1kg",
          "price": 950.00,
          "isEggless": true,
          "isAvailable": true,
          "serves": "8-10 slices",
          "offer": "1/2kg Free with 1kg Egg variant"
        }
      ]
    }
  ]
}
```

---

#### `POST /api/orders/place`
* **Description**: Submits an order for Direct Placement or Cash on Delivery. Server calculates pricing independently.
* **Request Body**:
```json
{
  "items": [
    {
      "productId": "1",
      "weight": "1kg",
      "quantity": 1,
      "eggPreference": "eggless",
      "cakeMessage": "Happy Birthday Sarah!"
    }
  ],
  "customer": {
    "fullName": "Sarah Jenkins",
    "phone": "9876543210",
    "email": "sarah@example.com"
  },
  "address": {
    "street": "Flat 402, Royal Palms, MG Road",
    "city": "Chennai",
    "pincode": "600001"
  },
  "schedule": {
    "date": "2026-10-31",
    "timeSlot": "04:00 PM - 07:00 PM"
  },
  "paymentMethod": "COD",
  "specialInstructions": "Please ring bell twice",
  "idempotencyKey": "uuid-v4-client-nonce"
}
```
* **Validation Rules**:
  - `customer.phone`: Must match `/^[6-9]\d{9}$/` (10-digit Indian mobile).
  - `address.pincode`: Must match `/^\d{6}$/` (6-digit Indian PIN code).
  - `subtotal`: Must be `>= ₹300` (throws `MIN_ORDER_NOT_MET`).
  - If `paymentMethod === "COD"`, `subtotal` must be `>= ₹1,000` (throws `COD_THRESHOLD_NOT_MET`).
* **Response `200 OK`**:
```json
{
  "success": true,
  "orderId": "ORD-20261029-7842",
  "order": {
    "id": "ORD-20261029-7842",
    "subtotal": 1050.00,
    "sgst": 26.25,
    "cgst": 26.25,
    "tax": 52.50,
    "deliveryFee": 0.00,
    "total": 1102.50,
    "orderStatus": "CONFIRMED",
    "paymentStatus": "PENDING",
    "paymentMethod": "COD"
  }
}
```

---

### 3.2 Payment Gateway Endpoints

#### `POST /api/razorpay/create-order`
* **Description**: Calculates authoritative order total, creates an internal order in `PENDING` state, and generates a Razorpay Order ID.
* **Request Body**: Same schema as `POST /api/orders/place`.
* **Response `200 OK`**:
```json
{
  "success": true,
  "orderId": "ORD-20261029-9124",
  "razorpayOrderId": "order_RNv2j8G9K1",
  "amount": 110250,
  "currency": "INR",
  "keyId": "rzp_test_public_key_here",
  "customer": {
    "name": "Sarah Jenkins",
    "email": "sarah@example.com",
    "contact": "9876543210"
  }
}
```
* **Amount Representation**: Returned as integer minor units (paise: `110250 = ₹1,102.50`) for Razorpay Standard Checkout JS.

---

#### `POST /api/razorpay/verify-payment`
* **Description**: Verifies the HMAC-SHA256 signature using `crypto.timingSafeEqual`. Confirms payment and updates order state.
* **Request Body**:
```json
{
  "orderId": "ORD-20261029-9124",
  "razorpay_order_id": "order_RNv2j8G9K1",
  "razorpay_payment_id": "pay_RNv3x4L7P2",
  "razorpay_signature": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
}
```
* **Security Checks**:
  1. Verify `order.razorpayOrderId === razorpay_order_id` (prevention of order-swapping).
  2. Compute `expected = HMAC_SHA256(order_id + "|" + payment_id, secret)`.
  3. Constant-time comparison `crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))`.
* **Side Effects**:
  - Updates order status: `CONFIRMED`.
  - Updates payment status: `PAID`.
  - Records `paidAt: NOW()`.
  - Sends Order Confirmation HTML Email via SMTP.
* **Response `200 OK`**:
```json
{
  "success": true,
  "orderId": "ORD-20261029-9124",
  "paymentStatus": "PAID",
  "alreadyProcessed": false
}
```

---

### 3.3 Administration Endpoints

#### `POST /api/admin/auth/login`
* **Description**: Admin authentication with brute-force rate limiting (5 attempts/15 min) and PBKDF2 hash verification.
* **Request Body**:
```json
{
  "email": "admin@example.com",
  "password": "SecurePassword123!"
}
```
* **Response `200 OK`**:
  - Sets `Set-Cookie: admin_token=<jwt>; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=3600`
```json
{
  "success": true,
  "message": "Admin login successful!",
  "user": {
    "userId": "1",
    "email": "admin@example.com",
    "fullName": "Operations Manager",
    "role": "SUPERADMIN"
  },
  "token": "eyJhbGciOiJIUzI1NiIsIn..."
}
```

---

#### `POST /api/admin/orders/cancel`
* **Description**: Cancels an order. If paid online via Razorpay, automatically triggers a full or partial refund via the Razorpay API.
* **Headers**: `Authorization: Bearer <token>` or `admin_token` cookie.
* **Request Body**:
```json
{
  "orderId": "ORD-20261029-9124",
  "reason": "Customer requested cancellation prior to kitchen preparation"
}
```
* **Business Logic**:
  - If `paymentMethod === "COD"`: Order marked `CANCELLED`, Payment marked `CANCELLED`.
  - If Online Payment (`PAID`): Calls `razorpay.payments.refund(paymentId, { amount, notes })`. Order marked `CANCELLED`, Payment marked `REFUNDED`.
  - Sends Order Cancellation & Refund Email to customer.
* **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Order #ORD-20261029-9124 cancelled and refund of ₹1,102.50 processed successfully.",
  "refundId": "rfnd_RNv8y9Z1X2",
  "orderStatus": "CANCELLED",
  "paymentStatus": "REFUNDED"
}
```

---

#### `PUT /api/admin/products/[id]`
* **Description**: Dual-permission product updater.
* **Scenarios**:
  - **Admin & Superadmin**: Can submit `{ "isActive": false }` to immediately pause sales across the storefront.
  - **Superadmin Only**: Can submit full modifications (Name, Variants, Prices, Category, Images). Normal Admin receives `403 Forbidden`.
* **Request Body (Partial - Pause/Resume)**:
```json
{
  "isActive": false
}
```
* **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Product sales paused in database!",
  "product": {
    "id": "1",
    "isActive": false
  }
}
```

---

### 3.4 Delivery Rider Logistics Endpoints

#### `POST /api/delivery/orders/[id]/deliver`
* **Description**: Handover completion by delivery rider. Requires 4-digit OTP provided by recipient.
* **Headers**: `Authorization: Bearer <rider_token>`
* **Request Body**:
```json
{
  "otp": "4829",
  "partnerName": "John Rider",
  "partnerPhone": "9876543211",
  "bypassOtp": false
}
```
* **Verification**:
  - Asserts `order.deliveryOtp === body.otp`.
  - Rejects if incorrect: `{ "success": false, "error": "Invalid 4-digit Delivery OTP" }` (`400 Bad Request`).
* **Side Effects**:
  - `status: "DELIVERED"`
  - `deliveryOtpVerified: true`
  - `deliveredAt: NOW()`
  - If `paymentMethod === "COD"`, `paymentStatus` transitioned from `PENDING` to `PAID`.
  - Sends Delivery Confirmation Email with attached receipt.
* **Response `200 OK`**:
```json
{
  "success": true,
  "message": "Order successfully confirmed as DELIVERED!",
  "deliveredAt": "2026-10-29T19:30:00.000Z",
  "paymentStatus": "PAID"
}
```

---

## 4. Error Code Reference Catalog

| Code | HTTP Status | Description |
| :--- | :--- | :--- |
| `EMPTY_CART` | 400 | Cart array contains zero items or is missing. |
| `INVALID_QUANTITY` | 400 | Item quantity is `<= 0`, non-integer, or exceeds max limit of 50. |
| `PRODUCT_NOT_FOUND` | 404 | Product ID does not exist or has been permanently deleted. |
| `PRICE_UNRESOLVED` | 400 | Server could not determine variant price from catalog. |
| `MIN_ORDER_NOT_MET` | 400 | Order subtotal is below the mandatory minimum of ₹300. |
| `COD_THRESHOLD_NOT_MET` | 400 | Cash on Delivery chosen for order subtotal below ₹1,000. |
| `VALIDATION_ERROR` | 400 | Malformed phone, pincode, email, or missing delivery schedule. |
| `ORDER_NOT_FOUND` | 404 | Specified `orderId` or `orderNumber` does not exist in store. |
| `ORDER_MISMATCH` | 400 | Razorpay Order ID mismatch between server record and client payload. |
| `SIGNATURE_INVALID` | 400 | Cryptographic HMAC signature failed verification. |
| `UNAUTHORIZED` | 401 | Missing token, invalid credentials, or expired session. |
| `FORBIDDEN` | 403 | User role lacks required permission (e.g. Admin editing Superadmin field). |
| `RATE_LIMITED` | 429 | Sliding-window threshold exceeded for client IP. |
| `INTERNAL_ERROR` | 500 | Unhandled database or external service failure. |
