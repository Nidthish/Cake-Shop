# Core Business Rules & Invariants Specification

## 1. Product Catalog & Dietary Invariants

### 1.1 Sales State & Public Visibility
* **Rule BR-CAT-01**: A product is visible to public storefront customers if and only if `product.isActive === true`.
* **Rule BR-CAT-02**: When an administrator toggles `isActive: false` (Pausing Sales), the item is instantly hidden from all customer listing pages (`/cakes`, `/dry-cakes`, `/snacks`) and category searches.
* **Rule BR-CAT-03**: In-flight carts containing a paused product will fail checkout validation at the server recomputation stage with error `PRODUCT_NOT_FOUND`.

### 1.2 Dietary Classification & Variants
* **Rule BR-CAT-04 (Eggless Availability)**:
  - Standard Celebration Cakes have `egglessAvailable = true` by default.
  - Korean Bento Cakes have `egglessAvailable = false` by default unless explicitly configured otherwise.
  - Standard savoury snacks, breads, and buns do not support dietary toggling.
* **Rule BR-CAT-05 (Variant Fallback Invariant)**:
  - If a client submits an order item with an unrecognised weight or missing variant identifier, the server falls back authoritatively to the first registered variant (`product.variants[0]`) rather than trusting any client-supplied price.

---

## 2. Authoritative Pricing Engine & Tax Mathematics

### 2.1 Complete Client Price Discard
* **Rule BR-PRC-01**: The server **NEVER** trusts or accepts line item prices, subtotals, tax figures, or totals submitted in client HTTP bodies.
* **Rule BR-PRC-02**: All pricing is resolved authoritatively on the backend by querying active variants from PostgreSQL for the given `productId` and `weight`.

### 2.2 Mathematical Formulas & Rounding
Every order computation executes in the following strict order of operations:

$$\text{lineTotal} = \text{round}_2(\text{unitPrice} \times \text{quantity})$$
$$\text{subtotal} = \text{round}_2\left(\sum \text{lineTotal}\right)$$

* **Rule BR-PRC-03 (Minimum Order Subtotal)**:
  $$\text{subtotal} \ge \text{MIN\_ORDER\_SUBTOTAL} \quad (\text{₹}300.00)$$
  If `subtotal < 300`, checkout is rejected with `MIN_ORDER_NOT_MET`.

$$\text{sgst} = \text{round}_2(\text{subtotal} \times 0.025)$$
$$\text{cgst} = \text{round}_2(\text{subtotal} \times 0.025)$$
$$\text{tax} = \text{sgst} + \text{cgst} \quad (5\%\text{ total GST})$$
$$\text{deliveryFee} = 0.00 \quad (\text{Complimentary Handcrafted Delivery})$$
$$\text{total} = \text{round}_2(\text{subtotal} + \text{tax} + \text{deliveryFee})$$

Where $\text{round}_2(x) = \frac{\lfloor x \times 100 + 0.5 \rfloor}{100}$.

---

## 3. Payment Method Constraints & Gateways

### 3.1 Cash on Delivery (COD) Threshold
* **Rule BR-PAY-01**: Cash on Delivery is strictly restricted to orders with a subtotal of at least ₹1,000:
  $$\text{COD\_Eligible} \iff \text{subtotal} \ge 1000.00$$
* **Rule BR-PAY-02**: If a user selects `paymentMethod: "COD"` with `subtotal < 1000`, the server terminates the request with HTTP 400 and error code `COD_THRESHOLD_NOT_MET`.

### 3.2 Online Gateway (Razorpay) Integrity
* **Rule BR-PAY-03**: Payment order amounts are passed to Razorpay in integer paise:
  $$\text{amountInPaise} = \text{round}(\text{total} \times 100)$$
* **Rule BR-PAY-04**: An order cannot be confirmed unless the cryptographic HMAC-SHA256 signature is verified in constant time:
  $$\text{HMAC\_SHA256}(\text{order\_id} \parallel \text{payment\_id}, \text{secret}) = \text{signature}$$
* **Rule BR-PAY-05**: Verification must confirm that the Razorpay order ID in the gateway signature exactly matches the `order.razorpayOrderId` registered on the server.

---

## 4. Promotional Offers & Discounts

### 4.1 "Buy 1kg Get 1/2kg Free" Invariant
* **Rule BR-OFF-01**: The "Buy 1kg Get 1/2kg Free" offer applies **strictly to With-Egg cakes**.
* **Rule BR-OFF-02**: If an order item specifies `eggPreference: "eggless"` or `isEggless: true`, any associated offer is discarded and set to `undefined`.
* **Rule BR-OFF-03**: Promotional free variants are recorded in `product_offers` and cannot be claimed independently without purchasing the parent variant.

---

## 5. Delivery Logistics & Verification OTP

### 5.1 Address & Contact Invariants
* **Rule BR-DEL-01 (Phone)**: Must be a valid 10-digit Indian mobile number matching regex `^[6-9]\d{9}$`.
* **Rule BR-DEL-02 (Pincode)**: Must be a valid 6-digit Indian Postal PIN code matching regex `^\d{6}$`.
* **Rule BR-DEL-03 (Schedule)**: `schedule.date` must not be in the past; `schedule.timeSlot` must be selected from approved delivery windows.

### 5.2 Delivery Verification OTP
* **Rule BR-DEL-04**: At order creation, a cryptographically random 4-digit numeric OTP is generated and saved in `orders.delivery_otp`.
* **Rule BR-DEL-05**: The OTP is communicated only to the customer via order confirmation email.
* **Rule BR-DEL-06**: Delivery riders cannot transition an order to `DELIVERED` without submitting the matching 4-digit OTP.
* **Rule BR-DEL-07 (COD Settlement)**: When an order with `paymentMethod === "COD"` is confirmed as `DELIVERED` via OTP verification, the system automatically transitions `paymentStatus` to `PAID`.

---

## 6. Order Cancellation & Automated Refunds

* **Rule BR-ORD-01 (Customer Cancellation)**: Customers may cancel an order through the portal if and only if `order.status === "PENDING"`.
* **Rule BR-ORD-02 (Admin Cancellation)**: Administrators may cancel an active order at any point prior to `status === "DELIVERED"`.
* **Rule BR-ORD-03 (Automated Online Refund)**:
  - If a cancelled order was paid online via Razorpay (`paymentStatus === "PAID"`), the server immediately executes an automated refund via Razorpay Refund API (`payments.refund`).
  - Upon successful refund response from the gateway, the system updates `payments.payment_status = "REFUNDED"` and records `refund_id`.
* **Rule BR-ORD-04 (COD Cancellation)**: If a cancelled order was placed under Cash on Delivery, the order is marked `CANCELLED` and `payments.payment_status = "CANCELLED"` with zero financial refund transaction.

---

## 7. Role-Based Access Control (RBAC) & Rate Limiting

### 7.1 Role Hierarchy & Permissions
| Permission / Capability | SUPERADMIN | ADMIN | STAFF | RIDER | CUSTOMER | GUEST |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Browse Active Catalog | Yes | Yes | Yes | Yes | Yes | Yes |
| Place Order / Checkout | Yes | Yes | Yes | No | Yes | Yes |
| View Assigned Deliveries | Yes | Yes | No | Yes | No | No |
| Verify Delivery OTP | Yes | Yes | No | Yes | No | No |
| Toggle Product Sales (`isActive`) | Yes | Yes | No | No | No | No |
| Edit Product Details & Prices | Yes | No | No | No | No | No |
| Create / Delete Products | Yes | No | No | No | No | No |
| Cancel Order & Trigger Refund | Yes | Yes | No | No | No | No |
| Manage System Users & Roles | Yes | No | No | No | No | No |

### 7.2 Rate Limiting Protection Thresholds
* **Admin Login (`/api/admin/auth/login`)**: Maximum 5 requests per 15 minutes per IP address (OWASP Brute-Force Defense).
* **Rider Login (`/api/delivery/auth/login`)**: Maximum 10 requests per 15 minutes per IP address.
* **Checkout & Razorpay Intent (`/api/razorpay/*`, `/api/orders/place`)**: Maximum 10 requests per minute per IP address.
* **Public Catalog In-Memory Cache**: 60-second shared RAM cache with lazy evaluation (zero idle database load).
