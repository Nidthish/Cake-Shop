# Order & Payment Lifecycle State Machines

## 1. Order Lifecycle State Machine

### 1.1 State Diagram
```mermaid
stateDiagram-v2
    [*] --> PENDING : Order Created (Online Payment Intent)
    [*] --> CONFIRMED : Order Placed (COD Validated)
    
    PENDING --> CONFIRMED : Signature Verified / Payment Captured
    PENDING --> CANCELLED : Payment Timeout / Client Abort
    
    CONFIRMED --> PREPARING : Kitchen Accepts Order
    CONFIRMED --> CANCELLED : Cancelled by Customer or Admin
    
    PREPARING --> OUT_FOR_DELIVERY : Rider Assigned & Picked Up
    PREPARING --> CANCELLED : Kitchen Exception / Admin Cancel
    
    OUT_FOR_DELIVERY --> DELIVERED : OTP Verified at Customer Handover
    OUT_FOR_DELIVERY --> CANCELLED : Delivery Attempt Failed / Rejected
    
    CANCELLED --> REFUNDED : Automated Gateway Refund Completed
    
    DELIVERED --> [*]
    REFUNDED --> [*]
    CANCELLED --> [*]
```

### 1.2 Transition Matrix
| Current State | Target State | Trigger / Event | Actor | Preconditions / Guards | Side Effects |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `[*] (None)` | `PENDING` | `create-order` | Customer / System | Subtotal >= ₹300, valid address & schedule | Razorpay order generated; order stored; payment created |
| `[*] (None)` | `CONFIRMED` | `place (COD)` | Customer / System | Subtotal >= ₹1,000, valid address & schedule | Delivery OTP generated; confirmation email sent |
| `PENDING` | `CONFIRMED` | `verify-payment` | System | Valid HMAC-SHA256 signature; order ID match | Payment marked `PAID`; confirmation email dispatched |
| `PENDING` | `CANCELLED` | Abort / Timeout | Customer / System | Payment uncompleted within timeout window | Order cancelled; resources released |
| `CONFIRMED` | `PREPARING` | Accept in Kitchen | Staff / Admin | Kitchen capacity available | Order assigned to baker; preparation queue updated |
| `CONFIRMED` | `CANCELLED` | Admin / User Cancel | Customer / Admin | Order not yet baked or dispatched | Automated refund triggered if online paid |
| `PREPARING` | `OUT_FOR_DELIVERY` | Dispatch to Rider | Admin / Rider | Order packed; rider assigned | `assignedAt` recorded; tracking link active |
| `OUT_FOR_DELIVERY` | `DELIVERED` | OTP Handover | Rider | Matching 4-digit customer OTP provided | `deliveredAt` recorded; COD payment set to `PAID`; email sent |
| `OUT_FOR_DELIVERY` | `CANCELLED` | Delivery Failed | Rider / Admin | Customer unreachable or delivery refused | Reason recorded; order cancelled; refund if online paid |
| `CANCELLED` | `REFUNDED` | Refund Captured | System / Admin | Prior payment was `PAID` via Razorpay | `payments.refund_id` stored; refund confirmation email sent |

---

## 2. Payment Lifecycle State Machine

### 2.1 State Diagram
```mermaid
stateDiagram-v2
    [*] --> PENDING : Payment Record Initialized
    
    PENDING --> INITIATED : Gateway Order Created (Razorpay)
    PENDING --> PAID : COD Order Delivered (Cash Collected)
    PENDING --> CANCELLED : COD Order Cancelled
    
    INITIATED --> PAID : HMAC-SHA256 Signature Verified / Webhook
    INITIATED --> PAYMENT_FAILED : Signature Mismatch / Gateway Error
    
    PAYMENT_FAILED --> INITIATED : Customer Retries Payment
    
    PAID --> REFUNDED : Admin Cancellation / Automated Refund
    
    PAID --> [*]
    REFUNDED --> [*]
    CANCELLED --> [*]
```

### 2.2 Payment State Transition Matrix
| Current State | Target State | Trigger Event | Guard Condition | Side Effects |
| :--- | :--- | :--- | :--- | :--- |
| `[*] (None)` | `PENDING` | Order Created | Order total verified > 0 | Payment record saved with currency `INR` and order ID |
| `PENDING` | `INITIATED` | Gateway Order Call | `amount >= 30000` paise | `razorpay_order_id` attached |
| `INITIATED` | `PAID` | Signature Verification | Constant-time HMAC match | `paidAt: NOW()`, Order transitions to `CONFIRMED` |
| `INITIATED` | `PAYMENT_FAILED`| Bad Signature / Drop | HMAC mismatch or timeout | `failure_reason` logged |
| `PENDING (COD)` | `PAID` | OTP Delivery Handover | Correct 4-digit OTP supplied | Cash collected; payment settled; receipt updated |
| `PAID` | `REFUNDED` | Order Cancellation | `razorpayPaymentId != null` | Razorpay Refund API executed; `refund_id` logged |

---

## 3. Delivery Handover & OTP Verification Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Customer
    actor Rider
    participant Storefront as API Server
    participant DB as PostgreSQL
    participant SMTP as Email Service

    Note over Customer,Storefront: Order is OUT_FOR_DELIVERY
    Rider->>Customer: Arrives at delivery address
    Customer-->>Rider: Provides 4-digit Delivery OTP (e.g. "4829")
    Rider->>Storefront: POST /api/delivery/orders/[id]/deliver { otp: "4829" }
    
    activate Storefront
    Storefront->>DB: Fetch order record & delivery_otp
    DB-->>Storefront: Return order { deliveryOtp: "4829", paymentMethod: "COD" }
    
    alt OTP Mismatch
        Storefront-->>Rider: 400 Bad Request: "Invalid Delivery OTP"
    else OTP Valid
        Storefront->>DB: BEGIN TRANSACTION
        Storefront->>DB: UPDATE orders SET status = 'DELIVERED', delivered_at = NOW(), delivery_otp_verified = true
        opt Order is Cash on Delivery (COD)
            Storefront->>DB: UPDATE payments SET payment_status = 'PAID', paid_at = NOW()
        end
        Storefront->>DB: COMMIT TRANSACTION
        
        Storefront->>SMTP: Send Order Delivered Confirmation & Receipt
        Storefront-->>Rider: 200 OK: { success: true, message: "Order DELIVERED" }
    end
    deactivate Storefront
```

---

## 4. Concurrency, Race Conditions & Edge Cases

### 4.1 Webhook vs Browser Callback Race Condition
* **Scenario**: The customer's browser completes checkout, and Razorpay redirects while simultaneously dispatching a server-to-server webhook (`payment.captured`).
* **Resolution**:
  - The verification handler checks `if (order.paymentStatus === "PAID")`.
  - Whichever process reaches the database first transitions the order atomically inside a transaction.
  - The second handler acknowledges the event immediately with `{ success: true, alreadyProcessed: true }` and exits without executing duplicate side effects (e.g., zero duplicate confirmation emails).

### 4.2 Double Payment Attempt (Idempotency)
* **Scenario**: A user clicks the "Pay Now" button multiple times due to a laggy mobile network.
* **Resolution**:
  - A client-generated `idempotencyKey` is transmitted with the checkout request.
  - The server caches the key-to-order mapping in `HybridOrderStore`.
  - Subsequent requests with the identical idempotency key return the existing `orderId` and `razorpayOrderId` without creating a duplicate order record or duplicate Razorpay intent.

### 4.3 Concurrent Cancellation and Refund Lock
* **Scenario**: Two administrators attempt to cancel the same order simultaneously.
* **Resolution**:
  - The cancellation endpoint checks `if (order.status === "CANCELLED")` and rejects second-in-line requests.
  - Razorpay refund execution requires an unconsumed `razorpayPaymentId`. Once refunded, `paymentStatus` is set to `REFUNDED` inside the transaction boundary, preventing duplicate refund dispatches to the gateway.
