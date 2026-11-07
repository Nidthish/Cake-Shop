# Email Notification Subsystem — Complete Architectural & Operational Specification

> **Document Version:** 1.0.0  
> **Target Audience:** Engineering, Full-Stack Developers, DevOps, Store Administrators  
> **Source Component:** [`lib/email.ts`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/lib/email.ts)  
> **Associated PDF & Invoice Engine:** [`lib/invoice.ts`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/lib/invoice.ts)  
> **Consumer APIs & Triggers:**  
> - [`POST /api/orders/place`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/app/api/orders/place/route.ts) (Cash on Delivery & Direct orders)  
> - [`POST /api/razorpay/verify-payment`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/app/api/razorpay/verify-payment/route.ts) (Prepaid online payments)  
> - [`POST /api/razorpay/webhook`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/app/api/razorpay/webhook/route.ts) (Asynchronous payment reconciliation)  
> - [`POST /api/admin/orders/cancel`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/app/api/admin/orders/cancel/route.ts) (Order cancellations & refunds)  
> - [`lib/orders.ts`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/lib/orders.ts) (`markOrderDelivered` via Rider / Admin OTP handoff)  
> **Underlying Transport:** [Nodemailer](https://nodemailer.com) with SSL/TLS SMTP (Gmail App Password, Resend, Mailtrap, SendGrid)

---

## 1. Executive Summary & High-Level Architecture

The **Email Notification Subsystem** provides automated, transaction-grade customer communications for Lollipop Cake Shop. It is responsible for delivering branded HTML emails, delivery verification one-time passwords (OTP), tax receipt breakdowns, dynamic refund status updates, and attaching official machine-generated PDF tax invoices (`lib/invoice.ts`).

The system is architected for:
1. **Zero Customer Blindspots:** Every order phase (Confirmation, Delivery, Cancellation/Refund) triggers an immediate, beautifully styled email.
2. **Synchronized PDF Invoice Generation:** The order confirmation email dynamically compiles an official PDF tax invoice in-memory via `jsPDF` and attaches it directly as a MIME attachment.
3. **Non-Blocking Concurrency:** All email dispatches are guarded by `Promise.race` timeouts (5 seconds) to ensure that slow or unresponsive external SMTP servers never block the Next.js API route or delay customer checkout navigation.
4. **Resilient Fallback Mode:** In development or staging environments where SMTP credentials are omitted, the subsystem gracefully logs simulated email events without crashing or throwing unhandled rejections.

```mermaid
flowchart TD
    subgraph TriggerEvents ["Order Lifecycle Triggers"]
        COD["Cash on Delivery Order Placed<br/>(POST /api/orders/place)"]
        Prepaid["Razorpay Payment Verified<br/>(POST /api/razorpay/verify-payment)"]
        Webhook["Razorpay Payment Webhook<br/>(POST /api/razorpay/webhook)"]
        Delivered["Rider OTP Verified / Delivered<br/>(lib/orders.ts markOrderDelivered)"]
        Cancelled["Admin Order Cancellation<br/>(POST /api/admin/orders/cancel)"]
    end

    subgraph EmailService ["Email Service Engine (lib/email.ts)"]
        AuthCheck["Read SMTP Config & Credentials"]
        
        subgraph Builders ["HTML & PDF Compilers"]
            ConfirmHTML["generateOrderConfirmationHtml(order)"]
            PDFGen["generateInvoicePdf(order)<br/>(from lib/invoice.ts)"]
            DeliveredHTML["generateOrderDeliveredHtml(order)"]
            CancelHTML["generateOrderCancelledHtml(data)"]
        end

        Transport["Nodemailer Transporter<br/>(Pool: false, Port: 465/587)"]
    end

    subgraph Recipient ["Customer Mailbox"]
        MailInbox["Customer Inbox"]
        PDFAttached["Lollipop-Invoice-LOL-XXXX.pdf"]
    end

    COD --> ConfirmHTML
    COD --> PDFGen
    Prepaid --> ConfirmHTML
    Prepaid --> PDFGen
    Webhook --> ConfirmHTML
    Webhook --> PDFGen

    Delivered --> DeliveredHTML
    Cancelled --> CancelHTML

    ConfirmHTML --> Transport
    PDFGen -.->|In-Memory Buffer Attachment| Transport
    DeliveredHTML --> Transport
    CancelHTML --> Transport

    Transport --> MailInbox
    Transport -.-> PDFAttached
```

---

## 2. SMTP Transport Engine & Configuration

The email subsystem uses Nodemailer with dedicated configuration logic in `getTransporter()`:

```typescript
function getTransporter() {
  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = parseInt(process.env.SMTP_PORT || "465", 10);
  const user = (process.env.SMTP_USER || "").trim();
  const pass = (process.env.SMTP_PASS || "").replace(/\s+/g, "");

  if (!user || !pass) {
    console.warn(
      "⚠️ [Email Service Notice] SMTP_USER or SMTP_PASS is missing in environment variables. Email will be logged to console in test mode."
    );
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465, // true for 465 SSL, false for 587 TLS
    auth: {
      user,
      pass,
    },
    tls: {
      rejectUnauthorized: false,
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  });
}
```

### 2.1 Supported Environment Variables

| Variable | Type | Description | Default Fallback |
| :--- | :--- | :--- | :--- |
| `SMTP_HOST` | String | FQDN of the outbound SMTP server | `"smtp.gmail.com"` |
| `SMTP_PORT` | Number | SMTP port (`465` for SSL, `587` for STARTTLS) | `465` |
| `SMTP_USER` | String | SMTP account username or email address | `""` |
| `SMTP_PASS` | String | SMTP account password or Gmail 16-character App Password | `""` |
| `EMAIL_FROM` | String | Formatted sender name & address | `"Lollipop Cake Shop" <orders@lollipopcakeshop.in>` |
| `INITIAL_ADMIN_EMAIL` | String | Fallback mailbox if `EMAIL_FROM` is unset | `"orders@lollipopcakeshop.in"` |

### 2.2 Simulated Test Mode
If `SMTP_USER` or `SMTP_PASS` is omitted from the deployment environment, the email subsystem intercepts the dispatch:
```typescript
if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
  console.log(`ℹ️ [Email Test Mode] SMTP credentials not set. Simulated email sending to ${toAddress}.`);
  return { success: true, messageId: `test-simulated-${order.id}` };
}
```
This guarantees local developer sandboxes run without crashing during end-to-end checkout runs.

---

## 3. The Three Distinct Email Workflows

```mermaid
classDiagram
    class EmailService {
        +sendOrderConfirmationEmail(order: Order)
        +sendOrderDeliveredEmail(order: Order)
        +sendOrderCancelledEmail(data: OrderCancelledEmailData)
        +generateOrderConfirmationHtml(order: Order) string
        +generateOrderDeliveredHtml(order: Order) string
        +generateOrderCancelledHtml(data: OrderCancelledEmailData) string
    }

    class InvoiceEngine {
        +generateInvoicePdf(order: Order) Uint8Array
        +generateInvoiceHtml(order: Order, options) string
    }

    EmailService ..> InvoiceEngine : "Invokes generateInvoicePdf for confirmation email attachment"
```

---

### Workflow A: Order Confirmation & Tax Receipt Email

**Triggered by:**
- `POST /api/orders/place` (Cash on Delivery or Direct Bakery orders)
- `POST /api/razorpay/verify-payment` (Prepaid online card/UPI orders)
- `POST /api/razorpay/webhook` (Asynchronous webhook confirmation if user closed tab)

#### 1. Email Header & Subject
```typescript
subject: `🎂 Order Confirmed! Receipt & Tax Invoice for ${order.id} (Delivery OTP: ${order.deliveryOtp || "----"}) - Lollipop Cake Shop`
```

#### 2. HTML Visual Presentation (Luxury Bakery Brand Style)
- **Top Brand Masthead:** Deep burgundy header (`#802B52`) featuring Georgia serif typography and the subtitle *"Handcrafted Luxury Cakes & Pastries"*.
- **Green Confirmation Pill:** `🎉 Thank You! Your Order is Confirmed` with reassuring copy confirming that pastry chefs have begun preparation.
- **Delivery Verification OTP Card:** A prominent gold-bordered card (`#D4AF37`) rendering the 4-digit security code in 34px Courier monospace font. Explicitly instructs the customer: *"Please share this 4-digit security code with your delivery partner upon cake handoff to confirm delivery."*
- **Two-Column Logistics Grid:**
  - *Left Card:* Order ID, Payment Method (COD vs Prepaid), Payment Status badge, Order Placement Date.
  - *Right Card:* Recipient Name, Phone Number, Full Delivery Address, Delivery Date, Delivery Time Slot, and Manual Distance-Based Delivery Fee notice (₹5/km).
- **Custom Cake Message & Bakery Notes:** Displays any personalized message to be piped on the cake (e.g., `🎂 Name / Message on Cake: "Happy 5th Birthday Samantha!"`) and kitchen instructions.
- **Itemized Bakery Goods Table:** Alternating rows displaying:
  - Product Title in `#802B52`
  - Weight / Variant (e.g., `1kg`, `0.5kg`)
  - Egg Preference pill (`Eggless` in green `#2E7D32` or `With Egg` in amber `#D97706`)
  - Complimentary Promotional Offer tag (e.g., `🎁 Offer: Step 1: Get 1kg Free!`)
  - Quantity, Unit Rate, and Line Total
- **Financial Breakdown:**
  - Subtotal (taxable base)
  - SGST (2.5%)
  - CGST (2.5%)
  - Doorstep Delivery Note: *"₹5 / km (Calculated manually)"*
  - Total Paid Amount
- **WhatsApp Direct Escalation Banner:** One-click WhatsApp support button linking directly to `+91 9489569661` with the Order ID pre-populated.

#### 3. Automatic PDF Invoice Attachment
Before dispatching the message, `lib/email.ts` invokes `generateInvoicePdf(order)`:
```typescript
let pdfAttachment: any = null;
try {
  const pdfBytes = generateInvoicePdf(order);
  pdfAttachment = {
    filename: `Lollipop-Invoice-${order.id}.pdf`,
    content: Buffer.from(pdfBytes),
    contentType: "application/pdf",
  };
} catch (pdfErr) {
  console.warn(`⚠️ [Email Service] Could not generate PDF invoice for order ${order.id}:`, pdfErr);
}

const mailOptions = {
  from: fromAddress,
  to: toAddress,
  replyTo: smtpUser || undefined,
  subject: `🎂 Order Confirmed! Receipt & Tax Invoice for ${order.id} ...`,
  html: htmlContent,
  attachments: pdfAttachment ? [pdfAttachment] : [],
};
```

---

### Workflow B: Order Delivered Confirmation Email

**Triggered by:**
- Delivery Partner entering the matching 4-digit OTP in the Rider App / Portal
- Admin verifying OTP in the Admin Dashboard (`lib/orders.ts` -> `markOrderDelivered`)

#### 1. Purpose & Flow
- Serves as the customer's permanent proof of physical handover.
- Contains delivery timestamp, recipient verification confirmation, and delivery partner name.
- Note: PDF invoices are **not** re-attached on delivery emails (they are delivered on confirmation) to prevent redundant inbox bloat.

#### 2. Key Attributes in Delivery HTML
- Subject: `🎉 Your Order is Delivered Successfully! - Order ${order.id} | Lollipop Cake Shop`
- Emerald Success Header: `✨ Order Successfully Delivered!`
- Verified Delivery Details: Exact timestamp of delivery, recipient address, and delivering rider.
- Care & Storage Instructions:
  - *"Refrigerate below 4°C immediately upon receipt."*
  - *"Consume fresh within 24 hours of cutting."*
- Review & Feedback invitation.

---

### Workflow C: Order Cancellation & Refund Email

**Triggered by:**
- Admin cancelling an order in [`app/api/admin/orders/cancel/route.ts`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/app/api/admin/orders/cancel/route.ts)
- Automatic transaction rollback fail-safe in Razorpay verify payment (`app/api/razorpay/verify-payment/route.ts`)

#### 1. Cancellation Data Payload Interface
```typescript
export interface OrderCancelledEmailData {
  orderId: string;
  orderNumber?: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  deliveryDate?: string;
  deliveryTimeSlot?: string;
  streetAddress?: string;
  city?: string;
  pincode?: string;
  paymentMethod: string;
  totalAmount: number;
  cancellationReason: string;
  refundStatus?: string;
  refundId?: string | null;
  items?: Array<{
    name: string;
    weight?: string;
    quantity: number;
    unitPrice?: number;
    lineTotal?: number;
    cakeMessage?: string;
  }>;
}
```

#### 2. Dynamic Refund Logic (COD vs Online Payment)
The template automatically detects the payment method:
- **Cash on Delivery (COD):** Informs the customer that since the order was COD, no amount was charged, and no bank refund is necessary.
- **Online Prepaid (Razorpay / UPI / Card):**
  - Renders the **Razorpay Refund Transaction ID** (e.g. `rfnd_P10294812`).
  - Outlines the 5–7 banking day refund timeline to the original payment source.
  - Provides bank ARN / reference instructions if the customer requires assistance.

---

## 4. A to Z Master Data Dictionary for Emails

Every data point extracted from the order and rendered across email templates:

| Field Name | Type | Source Path | Email Visual Location |
| :--- | :--- | :--- | :--- |
| **Order ID** | String | `order.id` | Subject line, Masthead tag, WhatsApp button link |
| **Customer Full Name** | String | `order.customer.fullName` | Greeting, Billed To card, Shipping card |
| **Customer Email** | String | `order.customer.email` | Recipient address (`to:`), receipt confirmation |
| **Customer Mobile** | String | `order.customer.phone` | Delivery details card |
| **Delivery Street** | String | `order.address.street` | Delivery card address line 1 |
| **Delivery City** | String | `order.address.city` | Delivery card city |
| **Delivery Pincode** | String | `order.address.pincode` | Delivery card postal code |
| **Delivery Date** | String | `order.schedule.date` | Formatted Indian date (e.g., *"Sat, 31 Oct 2026"*) |
| **Delivery Time Slot** | String | `order.schedule.timeSlot` | Slot chip (e.g., *"10:00 AM - 01:00 PM"*) |
| **Delivery Verification OTP** | String | `order.deliveryOtp` | Centered 34px gold-dashed security box |
| **Custom Cake Message** | String | `order.cakeMessage` | Custom instructions callout |
| **Kitchen Notes** | String | `order.specialInstructions` | Bakery instructions banner |
| **Item Name** | String | `item.name` | Items table column 1 |
| **Item Variant** | String | `item.weight` | Items table subtitle |
| **Dietary Preference** | String | `item.eggPreference` | Green `Eggless` or Amber `With Egg` badge |
| **Promotional Offer** | String | `item.offer` | Purple `🎁 Offer: ...` highlight |
| **Item Quantity** | Number | `item.quantity` | Items table column 2 |
| **Item Unit Rate** | Number | `item.unitPrice` | Items table column 3 |
| **Item Line Total** | Number | `item.lineTotal` | Items table column 4 |
| **Taxable Subtotal** | Number | `order.subtotal` | Financial summary row 1 |
| **SGST (2.5%)** | Number | `order.sgst` | Financial summary row 2 |
| **CGST (2.5%)** | Number | `order.cgst` | Financial summary row 3 |
| **Delivery Charge Note** | String | Static policy | Distance charge note (₹5/km manual) |
| **Grand Total** | Number | `order.total` | Highlighted total row in bold `#802B52` |
| **Payment Method** | String | `order.paymentMethod` | COD, DIRECT, or Prepaid Online label |
| **Payment Status** | String | `order.paymentStatus` | Color-coded status badge (`PAID` / `PENDING`) |
| **Cancellation Reason** | String | `data.cancellationReason`| Callout box in cancellation email |
| **Razorpay Refund ID** | String | `data.refundId` | Monospace code block in refund email |
| **Delivery Partner** | String | `order.deliveryPartnerName`| Delivery success card |

---

## 5. Concurrency & Serverless Safeguards

In modern edge/serverless runtimes (Next.js App Router on Node.js), slow external SMTP network calls risk keeping worker functions alive, leading to execution timeouts.

To guarantee that an email dispatch failure **never** prevents an order from succeeding:
```typescript
// Pattern applied in app/api/orders/place and app/api/razorpay/verify-payment
try {
  await Promise.race([
    sendOrderConfirmationEmail(order),
    new Promise((resolve) => setTimeout(resolve, 5000)), // 5s timeout cap
  ]);
} catch (err) {
  console.error("❌ Failed to send order confirmation email:", err);
  // Execution continues; order placement succeeds
}
```

---

## 6. Developer & Administrative Troubleshooting

1. **Email Not Received in Development:**
   - Check server console for `[Email Test Mode]` log. If printed, add valid `SMTP_USER` and `SMTP_PASS` in `.env`.
   - For Gmail, create an **App Password** (16 characters) under Google Account > Security > 2-Step Verification > App Passwords.
2. **TLS / Port Issues:**
   - Port `465` enforces SSL (`secure: true`).
   - Port `587` enforces STARTTLS (`secure: false`).
3. **PDF Attachment Missing:**
   - Check logs for `[Email Service] Could not generate PDF invoice for order ...`.
   - Ensure `lib/invoice.ts` imports `jsPDF` properly and order items contain valid numerical pricing.
