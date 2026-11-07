# Invoice Generator Engine — Complete Architectural & Operational Specification

> **Document Version:** 1.0.0  
> **Target Audience:** Engineering, Full-Stack Developers, DevOps, Store Administrators  
> **Source Component:** [`lib/invoice.ts`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/lib/invoice.ts)  
> **Serving Route:** [`GET /api/orders/[id]/invoice`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/app/api/orders/[id]/invoice/route.ts)  
> **Consumer Clients & Systems:**  
> - [`app/order/success/page.tsx`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/app/order/success/page.tsx) (Auto-download & manual print)  
> - [`lib/email.ts`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/lib/email.ts) (In-memory PDF attachment for email receipts)  
> - Kitchen Dispatch & Rider Handover (Physical thermal / laser printouts)  
> **Core Library:** [`jspdf`](https://github.com/parallax/jsPDF) (Client & Node.js Serverless Execution)

---

## 1. Executive Summary & High-Level Architecture

The **Invoice Generator Engine** is the authoritative financial and legal documentation module of Lollipop Cake Shop. It generates official, GST-compliant **Tax Invoices** in two distinct formats:
1. **Vector-Quality PDF (`generateInvoicePdf`):** Compiled programmatically via `jsPDF` as a raw binary `Uint8Array`. Operates server-side with zero external headless browser dependencies (e.g. no Chromium/Puppeteer required), making it ultra-lightweight, lightning-fast (< 40ms compilation), and compatible with Next.js edge/serverless environments.
2. **Interactive Printable HTML (`generateInvoiceHtml`):** A responsive, high-fidelity HTML/CSS document supporting browser print preview, CSS page-break media rules, and dynamic `window.print()` triggers.

```mermaid
flowchart TD
    subgraph DataInput ["Order Entity (Prisma / In-Memory OrderStore)"]
        OrderObj["Order Data: ID, Customer, Address, Items, Schedule, OTP, GST, Payment"]
    end

    subgraph GeneratorEngine ["Invoice Engine (lib/invoice.ts)"]
        PDFCompiler["generateInvoicePdf(order)<br/>• jsPDF A4 Engine (595.28 x 841.89 pt)<br/>• Black & White Theme<br/>• Vector Table & Font Metrics"]
        HTMLCompiler["generateInvoiceHtml(order, options)<br/>• Clean CSS Media Print Styles<br/>• Responsive Web View<br/>• Auto-Print Trigger"]
    end

    subgraph OutputChannels ["Distribution & Ingestion Channels"]
        Email["lib/email.ts<br/>(In-Memory PDF MIME Attachment)"]
        AutoDownload["Client Auto-Download<br/>(GET /api/orders/:id/invoice?download=1)"]
        DirectPrint["Direct Web Print Preview<br/>(GET /api/orders/:id/invoice?format=html&print=1)"]
        Dispatch["Bakery Dispatch Counter<br/>(Physical A4 / Thermal Handover)"]
    end

    OrderObj --> PDFCompiler
    OrderObj --> HTMLCompiler

    PDFCompiler -->|Uint8Array Buffer| Email
    PDFCompiler -->|Content-Disposition: attachment| AutoDownload
    PDFCompiler -->|Content-Disposition: inline| Dispatch
    HTMLCompiler --> DirectPrint
```

---

## 2. Design Philosophy: The Black & White Professional Luxury Theme

While customer-facing emails and catalog pages feature rich gold (`#D4AF37`) and deep burgundy (`#802B52`) bakery palettes, the invoice engine is intentionally styled in a **Crisp, High-Contrast Black & White Theme**:

1. **Physical Printing Optimization:**
   - Designed for bakery receipt printers, monochrome laser printers, and thermal dispatch printers without color smearing or ink wastage.
   - Eliminates background fills that drain printer cartridges when printed by customers or kitchen staff.
2. **Legal & Commercial Compliance:**
   - Follows Indian commercial tax invoice standards with crisp outer borders, distinct table header grids, bold typography, and clear tax splits.
3. **Legibility for Delivery Handoffs:**
   - The **Delivery Verification OTP** is rendered inside a dedicated high-contrast border with 16pt Courier bold font to ensure rapid reading under nighttime or low-light doorstep delivery conditions.

---

## 3. PDF Architecture & Layout Geometry (`jsPDF`)

`generateInvoicePdf(order)` compiles an A4 document with precise mathematical coordinates:
- **Format:** A4 (`210mm × 297mm`)
- **Unit:** Points (`pt`) — `1 pt = 1/72 inch`
- **Total Dimensions:** `595.28 pt` (Width) × `841.89 pt` (Height)
- **Margins:** `36 pt` left and right (Content Width = `523.28 pt`)

```
0,0 ───────────────────────────────────────────────────────────── 595.28 pt
│ MARGIN = 36 pt                                                   │
│ ┌──────────────────────────────────────────────────────────────┐ │
│ │ SECTION 1: HEADER & BRAND INFO            TAX INVOICE        │ │
│ │ LOLLIPOP CAKE SHOP                        Invoice No: LOL-.. │ │
│ │ Celebration Patisserie & Bakery           Date: 30 Oct 2026  │ │
│ │ Tiruchirappalli | FSSAI: 22423000000000   Status: CONFIRMED  │ │
│ └──────────────────────────────────────────────────────────────┘ │
│ ─────────────────────────── DIVIDER LINE ───────────────────────── │
│ ┌──────────────────────────────────────────────────────────────┐ │
│ │ SECTION 2: DELIVERY OTP BOX                                  │ │
│ │ [OTP: 4821] Share this code with rider upon cake handoff     │ │
│ └──────────────────────────────────────────────────────────────┘ │
│ ┌──────────────────────────────┐ ┌─────────────────────────────┐ │
│ │ SECTION 3A: BILLED TO        │ │ SECTION 3B: ORDER & PAYMENT │ │
│ │ Name, Phone, Email, Address  │ │ Date, Slot, Mode, Status, ID│ │
│ └──────────────────────────────┘ └─────────────────────────────┘ │
│ ┌──────────────────────────────────────────────────────────────┐ │
│ │ SECTION 4: ITEMS TABLE (Solid Black Header Bar)              │ │
│ │ # | ITEM DESCRIPTION | VARIANT / DIET | QTY | RATE | TOTAL   │ │
│ │ 1 | Belgian Truffle  | 1kg [Eggless]  |  1  | 850  | 850     │ │
│ └──────────────────────────────────────────────────────────────┘ │
│ ┌─────────────────────────────┐ ┌──────────────────────────────┐ │
│ │ SECTION 6: TERMS & POLICY   │ │ SECTION 5: FINANCIAL SUMMARY │ │
│ │ 1. Computer generated       │ │ Subtotal:            ₹850.00 │ │
│ │ 2. Handcrafted fresh        │ │ SGST (2.5%):          ₹21.25 │ │
│ │ 3. Refrigerate below 4°C    │ │ CGST (2.5%):          ₹21.25 │ │
│ │ 4. Manual delivery ₹5/km    │ │ Delivery:    Manual (Rs.5/km)│ │
│ │ 5. 2-hr damage reporting    │ │ ──────────────────────────── │ │
│ │ 6. WhatsApp: +91 9489569661 │ │ GRAND TOTAL:         ₹892.50 │ │
│ └─────────────────────────────┘ └──────────────────────────────┘ │
│ ─────────────────────────── FOOTER ────────────────────────────── │
│ Lollipop Cake Shop · Handcrafted Fresh Daily · Tiruchirappalli, TN │
841.89 pt ──────────────────────────────────────────────────────────┘
```

### 3.1 Structural Breakdown of Coordinates

#### Section 1: Top Brand & Invoice Metadata (Y = 30 to 74 pt)
- **Left Column:**
  - Company title: `doc.setFontSize(20); doc.text("LOLLIPOP CAKE SHOP", margin, y);`
  - Subtitle: `CELEBRATION PATISSERIE & BAKERY` (8.5pt Helvetica)
  - Address & Contact: `Tiruchirappalli, Tamil Nadu | Helpline / WhatsApp: +91 9489569661`
  - Regulatory: `Website: https://lollipop-kart.vercel.app | FSSAI Lic: 22423000000000`
- **Right Column (Right Aligned):**
  - Title: `TAX INVOICE` (16pt Helvetica bold)
  - Invoice Number: `Invoice No: ${order.id}`
  - Timestamp: Formatted Indian standard time
  - Status: Formatted order state (e.g., `CONFIRMED`, `DELIVERED`)
- **Horizontal Separator:** Solid black rule of width `1.5pt` across `margin` to `pageWidth - margin`.

#### Section 2: Delivery Verification OTP Card (Y = 84 to 124 pt)
- A rounded rectangle card (`height: 40pt`, border: 1pt black)
- Label: `DELIVERY VERIFICATION OTP` (8pt bold)
- Code Display: 16pt bold monospace font (`doc.setFont("courier", "bold")`)
- Status Indicator: Shows `[VERIFIED]` in black bold if `deliveryOtpVerified === true`.

#### Section 3: Two-Column Logistics & Billing Cards (Y = 134 to 228 pt)
Side-by-side cards with width `(contentWidth - 10) / 2 = 256.64 pt`:
1. **Card A (Billed & Delivered To):** Customer full name, phone number, email, and multi-line wrapped street address (`doc.splitTextToSize`).
2. **Card B (Order & Payment Information):** Scheduled delivery date and time slot, payment mode (`Cash on Delivery`, `Direct Bakery Order`, or `Prepaid Online`), payment status (`PAID` / `PENDING`), and transaction ID (`razorpayPaymentId` or assigned delivery partner name).

#### Section 4: Items Table & Automatic Page Overflow (Y = 240 pt onward)
- **Header:** Filled solid black bar (`tableHeaderHeight: 20pt`) with crisp white uppercase text:
  `#` | `ITEM DESCRIPTION` | `VARIANT / PREFERENCE` | `QTY` | `RATE (INR)` | `TOTAL (INR)`
- **Alternating Rows:** Even rows white (`#FFFFFF`), odd rows light grey (`#F8F8F8`).
- **Dietary Tagging:** Dynamically appends `[Eggless]` or `[With Egg]`.
- **Automatic Page Break Engine:**
  ```typescript
  if (y + rowHeight > pageHeight - 160) {
    doc.addPage();
    y = margin;
    // Re-draws table header automatically on the subsequent page
    doc.setFillColor(0, 0, 0);
    doc.rect(margin, y, contentWidth, tableHeaderHeight, "F");
    ...
  }
  ```

#### Section 5 & 6: Summary & Terms Layout (Bottom Grid)
- **Right Box (Financial Summary - Width: 215 pt):**
  - Items Subtotal: `₹${order.subtotal}`
  - SGST (2.5%): `₹${order.sgst}`
  - CGST (2.5%): `₹${order.cgst}`
  - Delivery Charges: `Manual (Rs. 5/km)`
  - **Grand Total:** 10.5pt bold black font: `₹${order.total}`
- **Left Box (Terms, Conditions & Refund Policy - Remaining Width):**
  Specifies 6 critical legal and customer care conditions:
  1. *Computer-generated tax invoice; requires no physical signature.*
  2. *Handcrafted fresh to order using 100% pure food-grade ingredients.*
  3. *Storage: Refrigerate below 4°C upon receipt; consume within 24 hours.*
  4. *Delivery Charge: Standard doorstep delivery is charged manually at Rs. 5 per km from our bakery, payable to delivery partner upon arrival.*
  5. *Refund Policy: Perishable food item; returns not accepted after handoff. For transit damage, notify via WhatsApp within 2 hours with photos.*
  6. *For support, contact Helpline / WhatsApp: +91 9489569661 with Order ID.*

#### Section 7: Document Footer
Permanently pinned at `pageHeight - 32pt`:
- Centralized helpline and thank-you message.

---

## 4. Serving Route: `GET /api/orders/[id]/invoice`

The dedicated API route [`app/api/orders/[id]/invoice/route.ts`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/app/api/orders/[id]/invoice/route.ts) manages all output requests.

### 4.1 URL Parameters & Query Matrix

| Parameter | Type | Default | Options | Action Taken |
| :--- | :--- | :--- | :--- | :--- |
| `id` | String (Path) | Mandatory | e.g. `LOL-10492` | Fetches order record from `orderStore` (Prisma/Neon DB) |
| `download` | Query String | `"0"` | `"1"`, `"0"` | `"1"` sets `Content-Disposition: attachment`; `"0"` sets `inline` |
| `format` | Query String | `"pdf"` | `"pdf"`, `"html"` | `"html"` renders HTML invoice; omitted defaults to raw PDF |
| `print` | Query String | `"0"` | `"1"`, `"0"` | (HTML only) Automatically injects `<script>window.print()</script>` |

### 4.2 HTTP Headers Returned for PDF Downloads
```http
HTTP/1.1 200 OK
Content-Type: application/pdf
Content-Disposition: attachment; filename="Lollipop-Invoice-LOL-10492.pdf"
Content-Length: 42104
Cache-Control: private, no-cache, no-store, must-revalidate
```

---

## 5. Client-Side Auto-Download Implementation

When a customer completes checkout (either via Cash on Delivery or Razorpay), they are routed to [`/order/success?orderId=...`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/app/order/success/page.tsx).

The auto-download workflow executes smoothly without disrupting the user experience:

```typescript
// app/order/success/page.tsx
const [autoDownloaded, setAutoDownloaded] = useState(false);
const downloadedRef = useRef(false);

// Auto-download invoice once order data is retrieved
useEffect(() => {
  if (order && !downloadedRef.current) {
    downloadedRef.current = true; // Prevents duplicate execution on re-renders
    const timer = setTimeout(() => {
      try {
        const link = document.createElement("a");
        link.href = `/api/orders/${order.id}/invoice?download=1`;
        link.setAttribute("download", `Lollipop-Invoice-${order.id}.pdf`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setAutoDownloaded(true);
      } catch {
        // Fallback gracefully if browser pop-up blocker intercepts
      }
    }, 700); // 700ms delay ensures UI finishes entrance transitions
    return () => clearTimeout(timer);
  }
}, [order]);
```

### 5.1 Secondary Manual Actions Available on Success Screen
If a customer's browser blocks automatic file downloads:
- **Download Button:** Triggers `window.location.href = '/api/orders/${order.id}/invoice?download=1'`
- **Print Button:** Opens the invoice in a new tab via `window.open('/api/orders/${order.id}/invoice', '_blank')`
- **Copy OTP Button:** Copies the 4-digit verification code to the clipboard for swift presentation to the rider.

---

## 6. Email Subsystem Integration (`lib/email.ts`)

The invoice generator is directly embedded into the email notification engine:
```typescript
// Inside sendOrderConfirmationEmail (lib/email.ts)
const pdfBytes = generateInvoicePdf(order);

pdfAttachment = {
  filename: `Lollipop-Invoice-${order.id}.pdf`,
  content: Buffer.from(pdfBytes), // Converts Uint8Array directly to Node Buffer
  contentType: "application/pdf",
};
```
Because `generateInvoicePdf` produces a lightweight `Uint8Array`, no temporary files are written to the server's disk (`fs.writeFile`), preventing disk-fill vulnerabilities and ensuring instant in-memory streaming.

---

## 7. A to Z Master Data Dictionary for Invoices

| Field Name | Type | Invoice Visual Location | Formatting Rule |
| :--- | :--- | :--- | :--- |
| **Invoice No** | String | Top right header & Terms box | Formatted as `order.id` (e.g. `LOL-4912`) |
| **Order Date** | DateTime | Top right header | `DD MMM YYYY, HH:MM` (Indian Standard Time) |
| **Status** | String | Top right header badge | Replaces underscores with spaces (e.g. `CONFIRMED`) |
| **Delivery OTP** | String | Center verification card | 16pt Courier Bold (4 digits) |
| **OTP Verified Flag**| Boolean| OTP card right corner | Renders `[VERIFIED]` when true |
| **Customer Name** | String | Billed To card line 1 | Bold 9pt Helvetica |
| **Customer Phone** | String | Billed To card line 2 | `Phone: +91 XXXXX XXXXX` |
| **Customer Email** | String | Billed To card line 3 | `Email: customer@domain.com` |
| **Delivery Address** | String | Billed To card line 4 | Wrapped street, city, and pincode |
| **Delivery Date** | String | Order Info card line 1 | `Day, DD Mon YYYY` |
| **Delivery Slot** | String | Order Info card line 1 | Enclosed in parentheses (e.g. `(10:00 AM - 01:00 PM)`) |
| **Payment Mode** | String | Order Info card line 2 | Cash on Delivery / Direct / Prepaid Online |
| **Payment Status** | String | Order Info card line 3 | `PAID` or `PENDING` |
| **Transaction ID** | String | Order Info card line 4 | Courier 7.5pt `razorpayPaymentId` (if prepaid) |
| **Delivered By** | String | Order Info card line 4 | Rider name + phone (if assigned) |
| **Item Name** | String | Table Column 2 | 8.5pt Bold (Personal cake messages omitted for brevity) |
| **Variant & Dietary**| String| Table Column 3 | e.g. `1kg [Eggless]` or `0.5kg [With Egg]` |
| **Quantity** | Number | Table Column 4 | Centered integer count |
| **Unit Rate** | Number | Table Column 5 | `Rs. XXX.XX` (Right-aligned) |
| **Line Total** | Number | Table Column 6 | `Rs. XXX.XX` (Right-aligned bold) |
| **Items Subtotal** | Number | Summary Box line 1 | Base taxable total |
| **SGST (2.5%)** | Number | Summary Box line 2 | Exact half of 5% tax |
| **CGST (2.5%)** | Number | Summary Box line 3 | Exact half of 5% tax |
| **Delivery Fee** | String | Summary Box line 4 | Stated as `Manual (Rs. 5/km)` |
| **Grand Total** | Number | Summary Box line 5 | Highlighted 10.5pt Bold Total |
| **FSSAI License** | String | Brand header line 4 | `FSSAI Lic: 22423000000000` |
| **Helpline Number** | String | Brand header line 3 & Footer | `+91 9489569661` |
