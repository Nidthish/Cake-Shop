import nodemailer from "nodemailer";
import type { Order } from "@/types";
import { generateInvoicePdf } from "./invoice";
import { SITE_URL } from "./site";

/**
 * Configure Nodemailer SMTP Transporter
 * Compatible with Gmail SMTP (App Password) or standard SMTP servers.
 */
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
    secure: port === 465,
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

// ─────────────────────────────────────────────────────────────────────────────
// 1. ORDER CONFIRMATION / PLACED EMAIL (WITH OTP, INVOICE & TRACK ORDER LINK)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Generate a clean plain-text order confirmation email (Zero HTML tags)
 */
export function generateOrderConfirmationText(order: Order): string {
  const trackingUrl = `${SITE_URL}/track-order?orderId=${encodeURIComponent(order.id)}`;
  const formattedOrderDate = new Date(order.createdAt).toLocaleDateString("en-IN", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  const deliveryDateFormatted = new Date(order.schedule.date).toLocaleDateString("en-IN", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const paymentModeLabel =
    order.paymentMethod === "COD"
      ? "Cash on Delivery"
      : order.paymentMethod === "DIRECT"
      ? "Direct Bakery Order"
      : "Prepaid Online (Razorpay / UPI / Card)";

  const itemsText = order.items
    .map((item, idx) => {
      const eggInfo = item.eggPreference ? ` [${item.eggPreference === "eggless" ? "Eggless" : "With Egg"}]` : "";
      const offerInfo = item.offer ? ` (Offer: ${item.offer})` : "";
      const msgInfo = item.cakeMessage ? `\n   Message on Cake: "${item.cakeMessage}"` : "";
      return `${idx + 1}. ${item.name} (${item.weight}${eggInfo}${offerInfo})\n   Qty: ${item.quantity} x Rs. ${item.unitPrice.toFixed(2)} = Rs. ${item.lineTotal.toFixed(2)}${msgInfo}`;
    })
    .join("\n\n");

  return `LOLLIPOP CAKE SHOP — ORDER CONFIRMATION & RECEIPT
==================================================

Dear ${order.customer.fullName},

Thank you for ordering with Lollipop The Cake Shop! Your order #${order.id} has been confirmed and our master bakers are preparing your freshly handcrafted cakes.

--------------------------------------------------
🔐 DELIVERY VERIFICATION OTP: ${order.deliveryOtp || "----"}
Please share this 4-digit security code with our delivery partner upon cake handoff to verify delivery.
--------------------------------------------------

🚚 TRACK YOUR ORDER LIVE:
${trackingUrl}
(Click the link above to view your real-time delivery status, time slot, and order progress on our website)

ORDER DETAILS
--------------------------------------------------
Order ID:       ${order.id}
Order Date:     ${formattedOrderDate}
Payment Method: ${paymentModeLabel}
Payment Status: ${order.paymentStatus}

DELIVERY DETAILS
--------------------------------------------------
Recipient:      ${order.customer.fullName}
Phone:          ${order.customer.phone}
Address:        ${order.address.street}, ${order.address.city} - ${order.address.pincode}
Delivery Date:  ${deliveryDateFormatted}
Time Slot:      ${order.schedule.timeSlot}
Delivery Fee:   Calculated at Rs. 5/km from bakery (payable upon delivery)
${order.specialInstructions ? `Instructions:   ${order.specialInstructions}\n` : ""}${order.cakeMessage ? `Cake Message:   "${order.cakeMessage}"\n` : ""}
ORDERED ITEMS
--------------------------------------------------
${itemsText}

BILLING BREAKDOWN
--------------------------------------------------
Items Subtotal: Rs. ${order.subtotal.toFixed(2)}
SGST (2.5%):    Rs. ${order.sgst.toFixed(2)}
CGST (2.5%):    Rs. ${order.cgst.toFixed(2)}
Total Amount:   Rs. ${order.total.toFixed(2)}

📎 OFFICIAL TAX INVOICE:
Your official Tax Invoice PDF is attached to this email (Lollipop-Invoice-${order.id}.pdf).

NEED ASSISTANCE?
--------------------------------------------------
WhatsApp / Call: +91 96558 88829 / +91 84893 24697 / +91 73737 37810
Email: trichylollipop@gmail.com
Website: www.lollipopcakeshop.in

Lollipop Cake Shop • Handcrafted Fresh Daily
Sanjeevi Nagar & Andar Veedhi, Tiruchirappalli, Tamil Nadu
`;
}

/**
 * Generate a luxury HTML confirmation receipt for Lollipop Cake Shop
 */
export function generateOrderConfirmationHtml(order: Order): string {
  const trackingUrl = `${SITE_URL}/track-order?orderId=${encodeURIComponent(order.id)}`;
  const formattedDate = new Date(order.createdAt).toLocaleDateString("en-IN", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  const deliveryDateFormatted = new Date(order.schedule.date).toLocaleDateString("en-IN", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  const itemsHtml = order.items
    .map(
      (item) => `
      <tr>
        <td style="padding: 14px 16px; border-bottom: 1px solid #F1E6DF; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 14px; color: #1C0D0A;">
          <strong style="color: #962854; font-size: 15px;">${item.name}</strong><br />
          <span style="font-size: 12px; color: #7A6B72;">
            Weight / Variant: <strong>${item.weight}</strong>
            ${item.eggPreference ? ` | <span style="color: ${item.eggPreference === "eggless" ? "#2E7D32" : "#D97706"}; font-weight: bold;">${item.eggPreference === "eggless" ? "Eggless" : "With Egg"}</span>` : ""}
            ${item.offer ? ` | <span style="color: #962854; font-weight: bold;">🎁 Offer: ${item.offer}</span>` : ""}
          </span>
          ${item.cakeMessage ? `<br/><span style="font-size: 12px; color: #962854; font-style: italic;">🎂 Name / Message on Cake: "${item.cakeMessage}"</span>` : ""}
        </td>
        <td style="padding: 14px 16px; border-bottom: 1px solid #F1E6DF; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 14px; color: #1C0D0A; text-align: center; font-weight: bold;">
          ${item.quantity}
        </td>
        <td style="padding: 14px 16px; border-bottom: 1px solid #F1E6DF; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 14px; color: #1C0D0A; text-align: right;">
          ₹${item.unitPrice.toFixed(2)}
        </td>
        <td style="padding: 14px 16px; border-bottom: 1px solid #F1E6DF; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 14px; color: #962854; text-align: right; font-weight: bold;">
          ₹${item.lineTotal.toFixed(2)}
        </td>
      </tr>
    `
    )
    .join("");

  const paymentModeLabel =
    order.paymentMethod === "COD"
      ? "Cash on Delivery"
      : order.paymentMethod === "DIRECT"
      ? "Direct Bakery Order"
      : "Prepaid Online (Razorpay / UPI / Card)";

  return `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Order Confirmation - Lollipop Cake Shop</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: #FAF5EE; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;">
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #FAF5EE; padding: 30px 10px;">
      <tr>
        <td align="center">
          <!-- Main Container -->
          <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 650px; background-color: #FFFFFF; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 30px rgba(150, 40, 84, 0.08); border: 1px solid #E6DBCE;">
            
            <!-- Brand Header -->
            <tr>
              <td style="background-color: #962854; padding: 32px 30px; text-align: center; color: #FFFFFF;">
                <div style="display: inline-block; background-color: rgba(255,255,255,0.18); padding: 8px 18px; border-radius: 50px; font-size: 11px; font-weight: bold; letter-spacing: 2px; text-transform: uppercase; margin-bottom: 12px; color: #FFFFFF; border: 1px solid rgba(255,255,255,0.35);">
                  ✨ Official Order Receipt
                </div>
                <h1 style="margin: 0; font-size: 30px; font-weight: bold; letter-spacing: -0.5px; color: #FFFFFF; font-family: Georgia, serif;">
                  Lollipop Cake Shop
                </h1>
                <p style="margin: 6px 0 0 0; font-size: 13px; color: #F1E6DF; font-style: italic;">
                  Handcrafted Luxury Cakes & Pastries • Trichy
                </p>
              </td>
            </tr>

            <!-- Status Banner -->
            <tr>
              <td style="background-color: #FAF3EC; padding: 20px 30px; border-bottom: 1px solid #E6C184; text-align: center;">
                <div style="font-size: 18px; font-weight: bold; color: #1B5E20; margin-bottom: 4px;">
                  🎉 Thank You! Your Order is Confirmed
                </div>
                <div style="font-size: 13px; color: #5B1E38;">
                  Your order is received and our master bakers are preparing your handcrafted treats!
                </div>
              </td>
            </tr>

            <!-- Delivery Verification OTP Card -->
            <tr>
              <td style="padding: 24px 30px 0 30px;">
                <div style="background-color: #FFFDF8; border: 2px dashed #D4AF37; border-radius: 14px; padding: 18px 24px; text-align: center; box-shadow: 0 4px 15px rgba(212, 175, 55, 0.12);">
                  <div style="font-size: 11px; font-weight: bold; text-transform: uppercase; color: #962854; letter-spacing: 2px; margin-bottom: 6px;">
                    🔐 Delivery Verification OTP
                  </div>
                  <div style="font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #962854; font-family: 'Courier New', Courier, monospace; margin: 4px 0;">
                    ${order.deliveryOtp || "----"}
                  </div>
                  <p style="margin: 6px 0 0 0; font-size: 12.5px; color: #5C524E; line-height: 1.4;">
                    Please share this <strong>4-digit security code</strong> with your delivery partner upon cake handoff to verify delivery.
                  </p>
                </div>
              </td>
            </tr>

            <!-- Track My Order CTA Button -->
            <tr>
              <td style="padding: 20px 30px 0 30px; text-align: center;">
                <div style="background-color: #FAF5EE; border-radius: 14px; padding: 18px; border: 1px solid #E6DBCE;">
                  <div style="font-size: 13px; color: #4A3E39; margin-bottom: 12px; font-weight: 500;">
                    Want to check your cake preparation or delivery progress?
                  </div>
                  <a
                    href="${trackingUrl}"
                    target="_blank"
                    style="display: inline-block; background-color: #962854; color: #FFFFFF; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 14px; font-weight: bold; text-decoration: none; padding: 14px 32px; border-radius: 8px; box-shadow: 0 6px 16px rgba(150, 40, 84, 0.28); text-transform: uppercase; letter-spacing: 1px;"
                  >
                    🚚 Track My Order Live ➔
                  </a>
                  <div style="font-size: 11px; color: #7A6B72; margin-top: 10px;">
                    Direct link: <a href="${trackingUrl}" style="color: #962854; text-decoration: underline;">${trackingUrl}</a>
                  </div>
                </div>
              </td>
            </tr>

            <!-- Content Area -->
            <tr>
              <td style="padding: 24px 30px 30px 30px;">
                
                <!-- Order & Customer Summary Grid -->
                <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 25px;">
                  <tr>
                    <td width="50%" style="vertical-align: top; padding-right: 12px;">
                      <div style="background-color: #FAF5EE; padding: 16px; border-radius: 12px; border: 1px solid #E6DBCE;">
                        <span style="font-size: 11px; font-weight: bold; text-transform: uppercase; color: #962854; letter-spacing: 1px; display: block; margin-bottom: 6px;">
                          📋 Order & Transaction
                        </span>
                        <div style="font-size: 13px; color: #1C0D0A; line-height: 1.6;">
                          <strong>Order ID:</strong> <span style="color: #962854; font-weight: bold;">#${order.id}</span><br />
                          <strong>Payment Method:</strong> ${paymentModeLabel}<br />
                          <strong>Payment Status:</strong> <span style="background-color: ${order.paymentStatus === "PAID" ? "#E8F5E9" : "#FFF3E0"}; color: ${order.paymentStatus === "PAID" ? "#2E7D32" : "#E65100"}; padding: 2px 8px; border-radius: 4px; font-weight: bold; font-size: 11px;">${order.paymentStatus}</span><br />
                          <strong>Order Date:</strong> ${formattedDate}
                        </div>
                      </div>
                    </td>
                    <td width="50%" style="vertical-align: top; padding-left: 12px;">
                      <div style="background-color: #FAF5EE; padding: 16px; border-radius: 12px; border: 1px solid #E6DBCE;">
                        <span style="font-size: 11px; font-weight: bold; text-transform: uppercase; color: #962854; letter-spacing: 1px; display: block; margin-bottom: 6px;">
                          📍 Delivery Details
                        </span>
                        <div style="font-size: 13px; color: #1C0D0A; line-height: 1.6;">
                          <strong>Recipient:</strong> ${order.customer.fullName}<br />
                          <strong>Phone:</strong> ${order.customer.phone}<br />
                          <strong>Address:</strong> ${order.address.street}, ${order.address.city} - ${order.address.pincode}<br />
                          <strong>Scheduled Date:</strong> ${deliveryDateFormatted}<br />
                          <strong>Time Slot:</strong> <span style="color: #962854; font-weight: bold;">${order.schedule.timeSlot}</span><br />
                          <span style="font-size: 11px; color: #7A6B72; display: inline-block; margin-top: 4px;">🛵 <strong>Delivery Charge:</strong> Calculated at ₹5 per km from bakery, payable upon delivery.</span>
                        </div>
                      </div>
                    </td>
                  </tr>
                </table>

                ${order.cakeMessage || order.specialInstructions ? `
                <!-- Custom Instructions Banner -->
                <div style="background-color: #FFF8E7; border: 1px solid #E6C184; border-radius: 12px; padding: 14px 18px; margin-bottom: 25px;">
                  ${order.cakeMessage ? `<div style="font-size: 13px; color: #962854; margin-bottom: 4px;"><strong>🎂 Custom Message on Cake:</strong> "${order.cakeMessage}"</div>` : ""}
                  ${order.specialInstructions ? `<div style="font-size: 13px; color: #5B1E38;"><strong>📝 Bakery Instructions:</strong> ${order.specialInstructions}</div>` : ""}
                </div>
                ` : ""}

                <!-- Items Table Header -->
                <h3 style="margin: 0 0 12px 0; font-size: 16px; font-weight: bold; color: #5B1E38; font-family: Georgia, serif;">
                  🎂 Your Handcrafted Cakes
                </h3>

                <!-- Items Table -->
                <table width="100%" border="0" cellspacing="0" cellpadding="0" style="border-collapse: collapse; border: 1px solid #E6DBCE; border-radius: 12px; overflow: hidden; margin-bottom: 25px;">
                  <thead>
                    <tr style="background-color: #962854; color: #FFFFFF;">
                      <th align="left" style="padding: 12px 16px; font-size: 12px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">Item Description</th>
                      <th align="center" style="padding: 12px 16px; font-size: 12px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">Qty</th>
                      <th align="right" style="padding: 12px 16px; font-size: 12px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">Price</th>
                      <th align="right" style="padding: 12px 16px; font-size: 12px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${itemsHtml}
                  </tbody>
                </table>

                <!-- Invoice Breakdown -->
                <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 25px;">
                  <tr>
                    <td width="55%"></td>
                    <td width="45%">
                      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #FAF5EE; padding: 16px; border-radius: 12px; border: 1px solid #E6DBCE;">
                        <tr>
                          <td style="padding: 4px 0; font-size: 13px; color: #5B1E38;">Items Subtotal:</td>
                          <td style="padding: 4px 0; font-size: 13px; color: #1C0D0A; text-align: right; font-weight: bold;">₹${order.subtotal.toFixed(2)}</td>
                        </tr>
                        <tr>
                          <td style="padding: 4px 0; font-size: 13px; color: #5B1E38;">SGST (2.5%):</td>
                          <td style="padding: 4px 0; font-size: 13px; color: #1C0D0A; text-align: right;">₹${order.sgst.toFixed(2)}</td>
                        </tr>
                        <tr>
                          <td style="padding: 4px 0; font-size: 13px; color: #5B1E38;">CGST (2.5%):</td>
                          <td style="padding: 4px 0; font-size: 13px; color: #1C0D0A; text-align: right;">₹${order.cgst.toFixed(2)}</td>
                        </tr>
                        <tr>
                          <td style="padding: 4px 0; font-size: 13px; color: #5B1E38;">Delivery Charge:</td>
                          <td style="padding: 4px 0; font-size: 13px; color: #962854; text-align: right; font-weight: bold;">
                            ₹5 / km (Payable upon delivery)
                          </td>
                        </tr>
                        <tr>
                          <td colspan="2" style="padding-top: 10px; border-top: 1px solid #E6DBCE;"></td>
                        </tr>
                        <tr>
                          <td style="font-size: 16px; font-weight: bold; color: #962854;">Total Amount:</td>
                          <td style="font-size: 18px; font-weight: bold; color: #962854; text-align: right;">₹${order.total.toFixed(2)}</td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>

                <!-- Attached Invoice Box -->
                <div style="background-color: #FAF5EE; border: 1px dashed #962854; border-radius: 12px; padding: 14px 18px; margin-bottom: 25px; text-align: center;">
                  <span style="font-size: 13px; font-weight: bold; color: #962854;">
                    📎 Official Tax Invoice PDF Attached
                  </span>
                  <p style="margin: 4px 0 0 0; font-size: 12px; color: #5C524E;">
                    A printable PDF copy of your Tax Invoice (<strong>Lollipop-Invoice-${order.id}.pdf</strong>) has been generated and attached to this email.
                  </p>
                </div>

                <!-- Support Helpline Banner -->
                <div style="background-color: #E8F5E9; border: 1px solid #A5D6A7; border-radius: 12px; padding: 16px; text-align: center;">
                  <span style="font-size: 14px; font-weight: bold; color: #2E7D32;">
                    💬 Need Help or Order Customization?
                  </span>
                  <p style="margin: 4px 0 0 0; font-size: 12px; color: #1B5E20; line-height: 1.6;">
                    Call or WhatsApp our bakery desk directly at <strong>+91 96558 88829</strong> / <strong>+91 84893 24697</strong> / <strong>+91 73737 37810</strong> quoting Order ID <strong>#${order.id}</strong>.
                  </p>
                </div>

              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="background-color: #1C0D0A; padding: 24px 30px; text-align: center; color: #D8C3B3; font-size: 12px;">
                <p style="margin: 0 0 6px 0; font-weight: bold; color: #FFFFFF; font-size: 13px;">
                  Lollipop The Cake Shop · Handcrafted Fresh Daily
                </p>
                <p style="margin: 0 0 4px 0;">
                  Trichy Branches: Sanjeevi Nagar &amp; Andar Veedhi
                </p>
                <p style="margin: 0; color: #E6C184;">
                  Website: <a href="https://www.lollipopcakeshop.in" style="color: #E6C184; text-decoration: none;">www.lollipopcakeshop.in</a>
                </p>
              </td>
            </tr>

          </table>
        </td>
      </tr>
    </table>
  </body>
  </html>
  `;
}

/**
 * Send Order Confirmation Email to the customer (Includes Invoice PDF & Track Order Link)
 */
export async function sendOrderConfirmationEmail(
  order: Order
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const toAddress = order.customer?.email?.trim();
    if (!toAddress || !toAddress.includes("@")) {
      console.warn(`⚠️ [Email Service] Skipping email: invalid customer email "${toAddress}" for Order ${order.id}`);
      return { success: false, error: "Invalid recipient email address" };
    }

    const smtpUser = (process.env.SMTP_USER || "").trim();
    let fromAddress = process.env.EMAIL_FROM?.trim();
    if (!fromAddress || !fromAddress.includes("@")) {
      const fallbackEmail = smtpUser || process.env.INITIAL_ADMIN_EMAIL || "orders@lollipopcakeshop.in";
      fromAddress = `"Lollipop Cake Shop" <${fallbackEmail}>`;
    }

    const htmlContent = generateOrderConfirmationHtml(order);
    const textContent = generateOrderConfirmationText(order);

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
      subject: `🎂 Order Confirmed! Receipt & Tax Invoice for #${order.id} (OTP: ${order.deliveryOtp || "----"}) - Lollipop Cake Shop`,
      text: textContent,
      html: htmlContent,
      attachments: pdfAttachment ? [pdfAttachment] : [],
    };

    console.log(`📧 [Email Service] Sending confirmation receipt to ${toAddress} for Order ${order.id}...`);

    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
      console.log(`ℹ️ [Email Test Mode] SMTP credentials not set. Simulated email sending to ${toAddress}.`);
      return { success: true, messageId: `test-simulated-${order.id}` };
    }

    const transporter = getTransporter();
    const info = await transporter.sendMail(mailOptions);
    console.log(`✅ [Email Service] Sent confirmation email successfully! Message ID: ${info.messageId}`);
    return { success: true, messageId: info.messageId };
  } catch (error: any) {
    console.error("❌ [Email Service Error] Failed to send email:", error?.message || error);
    return { success: false, error: error?.message || "Email sending failed" };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. ORDER DELIVERED EMAIL (WITH EXACT DELIVERED TIME, NO INVOICE ATTACHED)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Generate a clean plain-text order delivered email (Zero HTML tags)
 */
export function generateOrderDeliveredText(order: Order): string {
  const deliveredDate = order.deliveredAt ? new Date(order.deliveredAt) : new Date();
  const formattedDeliveredDate = deliveredDate.toLocaleDateString("en-IN", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  const itemsText = order.items
    .map((item, idx) => {
      const eggInfo = item.eggPreference ? ` [${item.eggPreference === "eggless" ? "Eggless" : "With Egg"}]` : "";
      return `${idx + 1}. ${item.name} (${item.weight}${eggInfo}) x ${item.quantity} = Rs. ${item.lineTotal.toFixed(2)}`;
    })
    .join("\n");

  return `LOLLIPOP CAKE SHOP — ORDER DELIVERED SUCCESSFULLY
==================================================

Dear ${order.customer.fullName},

🎉 Great news! Your order #${order.id} has been delivered successfully!
We hope our freshly baked, handcrafted treats make your special celebration extra sweet and memorable!

DELIVERY SUMMARY
--------------------------------------------------
Order Number:     #${order.id}
Delivered At:     ${formattedDeliveredDate}
Scheduled Slot:   ${order.schedule?.timeSlot || "Standard Delivery"}
Delivered To:     ${order.customer.fullName} (${order.customer.phone})
Delivery Address: ${order.address.street}, ${order.address.city} - ${order.address.pincode}
${order.deliveryPartnerName ? `Delivery Partner: ${order.deliveryPartnerName} ${order.deliveryPartnerPhone ? `(${order.deliveryPartnerPhone})` : ""}\n` : ""}Security Check:   Verified via Delivery OTP
Delivery Status:  DELIVERED

DELIVERED ITEMS
--------------------------------------------------
${itemsText}
${order.cakeMessage ? `\nMessage on Cake: "${order.cakeMessage}"\n` : ""}
Total Amount Paid: Rs. ${order.total.toFixed(2)} (${order.paymentStatus})

✨ HOW WAS YOUR CAKE EXPERIENCE?
We would love to hear your feedback! Share your celebration photos and reviews with us on WhatsApp at +91 96558 88829 / +91 84893 24697.

NEED ASSISTANCE?
--------------------------------------------------
WhatsApp / Call: +91 96558 88829 / +91 84893 24697 / +91 73737 37810
Email: trichylollipop@gmail.com
Website: www.lollipopcakeshop.in

Thank you for choosing Lollipop Cake Shop!
`;
}

/**
 * Generate a luxury HTML delivery receipt for Lollipop Cake Shop
 */
export function generateOrderDeliveredHtml(order: Order): string {
  const deliveredDate = order.deliveredAt ? new Date(order.deliveredAt) : new Date();
  const formattedDeliveryDate = deliveredDate.toLocaleDateString("en-IN", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  const itemsHtml = order.items
    .map(
      (item) => `
      <tr>
        <td style="padding: 14px 16px; border-bottom: 1px solid #F1E6DF; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 14px; color: #1C0D0A;">
          <strong style="color: #962854; font-size: 15px;">${item.name}</strong><br />
          <span style="font-size: 12px; color: #7A6B72;">
            Weight / Variant: <strong>${item.weight}</strong>
            ${item.eggPreference ? ` | <span style="color: ${item.eggPreference === "eggless" ? "#2E7D32" : "#D97706"}; font-weight: bold;">${item.eggPreference === "eggless" ? "Eggless" : "With Egg"}</span>` : ""}
            ${item.offer ? ` | <span style="color: #962854; font-weight: bold;">🎁 Offer: ${item.offer}</span>` : ""}
          </span>
          ${item.cakeMessage ? `<br/><span style="font-size: 12px; color: #962854; font-style: italic;">🎂 Name / Message on Cake: "${item.cakeMessage}"</span>` : ""}
        </td>
        <td style="padding: 14px 16px; border-bottom: 1px solid #F1E6DF; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 14px; color: #1C0D0A; text-align: center; font-weight: bold;">
          ${item.quantity}
        </td>
        <td style="padding: 14px 16px; border-bottom: 1px solid #F1E6DF; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 14px; color: #1C0D0A; text-align: right;">
          ₹${item.unitPrice.toFixed(2)}
        </td>
        <td style="padding: 14px 16px; border-bottom: 1px solid #F1E6DF; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 14px; color: #962854; text-align: right; font-weight: bold;">
          ₹${item.lineTotal.toFixed(2)}
        </td>
      </tr>
    `
    )
    .join("");

  return `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Order Delivered - Lollipop Cake Shop</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: #FAF5EE; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;">
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #FAF5EE; padding: 30px 10px;">
      <tr>
        <td align="center">
          <!-- Main Container -->
          <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 650px; background-color: #FFFFFF; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 30px rgba(150, 40, 84, 0.08); border: 1px solid #E6DBCE;">
            
            <!-- Brand Header -->
            <tr>
              <td style="background-color: #962854; padding: 32px 30px; text-align: center; color: #FFFFFF;">
                <div style="display: inline-block; background-color: rgba(255,255,255,0.18); padding: 8px 18px; border-radius: 50px; font-size: 11px; font-weight: bold; letter-spacing: 2px; text-transform: uppercase; margin-bottom: 12px; color: #FFFFFF; border: 1px solid rgba(255,255,255,0.35);">
                  ✨ Delivery Complete
                </div>
                <h1 style="margin: 0; font-size: 30px; font-weight: bold; letter-spacing: -0.5px; color: #FFFFFF; font-family: Georgia, serif;">
                  Lollipop Cake Shop
                </h1>
                <p style="margin: 6px 0 0 0; font-size: 13px; color: #F1E6DF; font-style: italic;">
                  Handcrafted Luxury Cakes & Pastries • Trichy
                </p>
              </td>
            </tr>

            <!-- Status Banner -->
            <tr>
              <td style="background-color: #E8F5E9; padding: 24px 30px; border-bottom: 1px solid #A5D6A7; text-align: center;">
                <div style="font-size: 22px; font-weight: bold; color: #1B5E20; margin-bottom: 6px;">
                  🎉 Your Order is Delivered Successfully!
                </div>
                <div style="font-size: 14px; color: #2E7D32; line-height: 1.5;">
                  We hope our handcrafted treats make your special moments even sweeter and more memorable!
                </div>
              </td>
            </tr>

            <!-- Delivered Details Summary -->
            <tr>
              <td style="padding: 24px 30px 0 30px;">
                <div style="background-color: #FFFDF8; border: 1px solid #E6DBCE; border-radius: 14px; padding: 18px 24px; box-shadow: 0 4px 15px rgba(212, 175, 55, 0.08);">
                  <table width="100%" border="0" cellspacing="0" cellpadding="0">
                    <tr>
                      <td style="font-size: 13px; color: #1C0D0A; line-height: 1.8;">
                        <strong>Order Number:</strong> <span style="color: #962854; font-weight: bold;">#${order.id}</span><br />
                        <strong>Delivered At:</strong> <span style="color: #1B5E20; font-weight: bold;">${formattedDeliveryDate}</span><br />
                        ${order.schedule?.timeSlot ? `<strong>Scheduled Delivery Slot:</strong> <span style="color: #962854; font-weight: bold;">${order.schedule.timeSlot}</span><br />` : ""}
                        <strong>Delivered To:</strong> ${order.customer.fullName} (${order.customer.phone})<br />
                        <strong>Address:</strong> ${order.address.street}, ${order.address.city} - ${order.address.pincode}<br />
                        ${order.deliveryPartnerName ? `<strong>Delivery Partner:</strong> ${order.deliveryPartnerName} ${order.deliveryPartnerPhone ? `(${order.deliveryPartnerPhone})` : ""}<br />` : ""}
                        <strong>Security Verification:</strong> <span style="color: #1B5E20; font-weight: bold;">Verified via Delivery OTP</span><br />
                        <strong>Status:</strong> <span style="background-color: #E8F5E9; color: #2E7D32; padding: 2px 8px; border-radius: 4px; font-weight: bold; font-size: 11px;">DELIVERED</span>
                      </td>
                    </tr>
                  </table>
                </div>
              </td>
            </tr>

            <!-- Content Area -->
            <tr>
              <td style="padding: 20px 30px 30px 30px;">
                ${order.cakeMessage ? `
                <div style="background-color: #FFF8E7; border: 1px solid #E6C184; border-radius: 12px; padding: 12px 16px; margin-bottom: 20px; font-size: 13px;">
                  <strong style="color: #962854;">🎂 Message on Cake:</strong> "${order.cakeMessage}"
                </div>
                ` : ""}

                <!-- Items Table Header -->
                <h3 style="margin: 0 0 12px 0; font-size: 16px; font-weight: bold; color: #5B1E38; font-family: Georgia, serif;">
                  🎂 Delivered Delicacies
                </h3>

                <!-- Items Table -->
                <table width="100%" border="0" cellspacing="0" cellpadding="0" style="border-collapse: collapse; border: 1px solid #E6DBCE; border-radius: 12px; overflow: hidden; margin-bottom: 25px;">
                  <thead>
                    <tr style="background-color: #962854; color: #FFFFFF;">
                      <th align="left" style="padding: 12px 16px; font-size: 12px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">Item Description</th>
                      <th align="center" style="padding: 12px 16px; font-size: 12px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">Qty</th>
                      <th align="right" style="padding: 12px 16px; font-size: 12px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">Price</th>
                      <th align="right" style="padding: 12px 16px; font-size: 12px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${itemsHtml}
                  </tbody>
                </table>

                <!-- Total Amount Summary -->
                <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 25px;">
                  <tr>
                    <td width="55%"></td>
                    <td width="45%">
                      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #FAF5EE; padding: 16px; border-radius: 12px; border: 1px solid #E6DBCE;">
                        <tr>
                          <td style="font-size: 15px; font-weight: bold; color: #962854;">Total Amount:</td>
                          <td style="font-size: 17px; font-weight: bold; color: #962854; text-align: right;">₹${order.total.toFixed(2)}</td>
                        </tr>
                        <tr>
                          <td style="font-size: 12px; color: #5B1E38; padding-top: 4px;">Payment Status:</td>
                          <td style="font-size: 12px; color: #1B5E20; font-weight: bold; text-align: right; padding-top: 4px;">${order.paymentStatus}</td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>

                <!-- WhatsApp Feedback Banner -->
                <div style="background-color: #E8F5E9; border: 1px solid #A5D6A7; border-radius: 12px; padding: 16px; text-align: center;">
                  <span style="font-size: 14px; font-weight: bold; color: #2E7D32; display: block; margin-bottom: 4px;">
                    ✨ How was your cake experience?
                  </span>
                  <p style="margin: 0; font-size: 12.5px; color: #1B5E20; line-height: 1.5;">
                    We would love to hear your feedback! Share your celebration photos &amp; reviews with us on WhatsApp at <strong>+91 96558 88829</strong> / <strong>+91 84893 24697</strong>.
                  </p>
                </div>

              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="background-color: #1C0D0A; padding: 24px 30px; text-align: center; color: #D8C3B3; font-size: 12px;">
                <p style="margin: 0 0 6px 0; font-weight: bold; color: #FFFFFF; font-size: 13px;">
                  Lollipop The Cake Shop · Handcrafted Fresh Daily
                </p>
                <p style="margin: 0 0 4px 0;">
                  Trichy Branches: Sanjeevi Nagar &amp; Andar Veedhi
                </p>
                <p style="margin: 0; color: #E6C184;">
                  Website: <a href="https://www.lollipopcakeshop.in" style="color: #E6C184; text-decoration: none;">www.lollipopcakeshop.in</a>
                </p>
              </td>
            </tr>

          </table>
        </td>
      </tr>
    </table>
  </body>
  </html>
  `;
}

/**
 * Send Order Delivered Email to customer (Without invoice - invoice is sent only on order placement)
 */
export async function sendOrderDeliveredEmail(
  order: Order
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const toAddress = order.customer?.email?.trim();
    if (!toAddress || !toAddress.includes("@")) {
      console.warn(`⚠️ [Email Service] Skipping delivery email: invalid customer email "${toAddress}" for Order ${order.id}`);
      return { success: false, error: "Invalid recipient email address" };
    }

    const smtpUser = (process.env.SMTP_USER || "").trim();
    let fromAddress = process.env.EMAIL_FROM?.trim();
    if (!fromAddress || !fromAddress.includes("@")) {
      const fallbackEmail = smtpUser || process.env.INITIAL_ADMIN_EMAIL || "orders@lollipopcakeshop.in";
      fromAddress = `"Lollipop Cake Shop" <${fallbackEmail}>`;
    }

    const htmlContent = generateOrderDeliveredHtml(order);
    const textContent = generateOrderDeliveredText(order);

    const mailOptions = {
      from: fromAddress,
      to: toAddress,
      replyTo: smtpUser || undefined,
      subject: `🎉 Your Order #${order.id} is Delivered Successfully! - Lollipop Cake Shop`,
      text: textContent,
      html: htmlContent,
      attachments: [], // No invoice attached on delivery
    };

    console.log(`📧 [Email Service] Sending delivery confirmation email to ${toAddress} for Order ${order.id}...`);

    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
      console.log(`ℹ️ [Email Test Mode] SMTP credentials not set. Simulated delivery email to ${toAddress}.`);
      return { success: true, messageId: `test-delivered-simulated-${order.id}` };
    }

    const transporter = getTransporter();
    const info = await transporter.sendMail(mailOptions);
    console.log(`✅ [Email Service] Sent delivery email successfully! Message ID: ${info.messageId}`);
    return { success: true, messageId: info.messageId };
  } catch (error: any) {
    console.error("❌ [Email Service Error] Failed to send delivery email:", error?.message || error);
    return { success: false, error: error?.message || "Email sending failed" };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. ORDER CANCELLED EMAIL (CLEARLY EXPLAINED REASON & REFUND, NO INVOICE)
// ─────────────────────────────────────────────────────────────────────────────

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

/**
 * Generate clean plain-text order cancellation email (Zero HTML tags)
 */
export function generateOrderCancelledText(data: OrderCancelledEmailData): string {
  const isCod =
    data.paymentMethod.toUpperCase() === "COD" ||
    data.paymentMethod.toUpperCase().includes("CASH");

  const itemsText = (data.items && data.items.length > 0)
    ? data.items
        .map((item, idx) => {
          const weightInfo = item.weight ? ` (${item.weight})` : "";
          const total = item.lineTotal || (item.unitPrice || 0) * (item.quantity || 1);
          return `${idx + 1}. ${item.name}${weightInfo} x ${item.quantity} = Rs. ${total.toFixed(2)}`;
        })
        .join("\n")
    : "";

  const refundDetailsText = !isCod
    ? `REFUND & PAYMENT INFORMATION
--------------------------------------------------
Original Payment Mode: Online Prepaid (${data.paymentMethod || "Razorpay / UPI / Cards"})
Refund Amount:         Rs. ${data.totalAmount.toFixed(2)}
Refund Status:         ${data.refundStatus === "REFUNDED" ? "Refund Initiated via Razorpay" : "Refund Initiated"}${data.refundId ? `\nGateway Refund ID:     ${data.refundId}` : ""}

⏱️ REFUND SETTLEMENT TIMELINE:
Your full refund of Rs. ${data.totalAmount.toFixed(2)} has been initiated back to your original source payment account (UPI / Bank Account / Card). According to Reserve Bank of India (RBI) and banking gateway standard settlement cycles, the funds will reflect in your account within 5 to 7 business days.`
    : `PAYMENT STATUS
--------------------------------------------------
Payment Method: Cash on Delivery (COD)
Order Amount:   Rs. ${data.totalAmount.toFixed(2)}
Note: Since this order was scheduled under Cash on Delivery, no payment was collected from you, and therefore no refund is required.`;

  return `LOLLIPOP CAKE SHOP — ORDER CANCELLATION NOTICE
==================================================

Dear ${data.customerName},

We regret to inform you that your order #${data.orderNumber || data.orderId} has been cancelled by our store management. Below are the complete cancellation and refund details.

--------------------------------------------------
📋 REASON FOR CANCELLATION:
"${data.cancellationReason || "Cancelled by store management"}"
--------------------------------------------------

${refundDetailsText}

CANCELLED ORDER SUMMARY
--------------------------------------------------
Order ID:       #${data.orderNumber || data.orderId}
Customer:       ${data.customerName}${data.customerPhone ? ` (${data.customerPhone})` : ""}
${data.streetAddress ? `Address:        ${data.streetAddress}, ${data.city || ""} - ${data.pincode || ""}\n` : ""}${data.deliveryDate ? `Scheduled Date: ${new Date(data.deliveryDate).toLocaleDateString("en-IN")}\n` : ""}${data.deliveryTimeSlot ? `Time Slot:      ${data.deliveryTimeSlot}\n` : ""}Total Amount:   Rs. ${data.totalAmount.toFixed(2)}
Status:         CANCELLED
${itemsText ? `\nCANCELLED ITEMS:\n${itemsText}\n` : ""}
NEED HELP OR WISH TO REORDER?
--------------------------------------------------
If you have any questions regarding your cancellation or refund, or if you would like to place a new order, our team is always ready to assist you:
WhatsApp / Call: +91 96558 88829 / +91 84893 24697 / +91 73737 37810
Email: trichylollipop@gmail.com
Website: www.lollipopcakeshop.in

Thank you for your understanding.
Lollipop Cake Shop • Handcrafted Fresh Daily
`;
}

/**
 * Generate a luxury HTML email for Order Cancellation & Refund Details
 */
export function generateOrderCancelledHtml(data: OrderCancelledEmailData): string {
  const isCod =
    data.paymentMethod.toUpperCase() === "COD" ||
    data.paymentMethod.toUpperCase().includes("CASH");

  const itemsHtml = (data.items && data.items.length > 0)
    ? data.items
      .map(
        (item) => `
        <tr>
          <td style="padding: 12px 14px; border-bottom: 1px solid #F1E6DF; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 13px; color: #1C0D0A;">
            <strong style="color: #962854; font-size: 14px;">${item.name}</strong>
            ${item.weight ? `<br/><span style="font-size: 12px; color: #7A6B72;">Weight / Variant: ${item.weight}</span>` : ""}
            ${item.cakeMessage ? `<br/><span style="font-size: 11px; color: #962854; font-style: italic;">🎂 Message: "${item.cakeMessage}"</span>` : ""}
          </td>
          <td style="padding: 12px 14px; border-bottom: 1px solid #F1E6DF; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 13px; color: #1C0D0A; text-align: center; font-weight: bold;">
            ${item.quantity}
          </td>
          <td style="padding: 12px 14px; border-bottom: 1px solid #F1E6DF; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 13px; color: #1C0D0A; text-align: right;">
            ₹${(item.unitPrice || 0).toFixed(2)}
          </td>
          <td style="padding: 12px 14px; border-bottom: 1px solid #F1E6DF; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 13px; color: #962854; text-align: right; font-weight: bold;">
            ₹${(item.lineTotal || (item.unitPrice || 0) * (item.quantity || 1)).toFixed(2)}
          </td>
        </tr>
      `
      )
      .join("")
    : "";

  return `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Order Cancellation - Lollipop Cake Shop</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: #FAF5EE; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;">
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #FAF5EE; padding: 30px 10px;">
      <tr>
        <td align="center">
          <!-- Main Container -->
          <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 650px; background-color: #FFFFFF; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 30px rgba(150, 40, 84, 0.08); border: 1px solid #E6DBCE;">
            
            <!-- Brand Header -->
            <tr>
              <td style="background-color: #962854; padding: 30px 28px; text-align: center; color: #FFFFFF;">
                <div style="display: inline-block; background-color: rgba(255,255,255,0.18); padding: 7px 16px; border-radius: 50px; font-size: 11px; font-weight: bold; letter-spacing: 2px; text-transform: uppercase; margin-bottom: 10px; color: #FFFFFF; border: 1px solid rgba(255,255,255,0.35);">
                  Order Cancellation Notice
                </div>
                <h1 style="margin: 0; font-size: 28px; font-weight: bold; letter-spacing: -0.5px; color: #FFFFFF; font-family: Georgia, serif;">
                  Lollipop Cake Shop
                </h1>
                <p style="margin: 6px 0 0 0; font-size: 13px; color: #F1E6DF; font-style: italic;">
                  Handcrafted Luxury Cakes & Pastries • Trichy
                </p>
              </td>
            </tr>

            <!-- Status Banner -->
            <tr>
              <td style="background-color: #FFF1F2; padding: 22px 28px; border-bottom: 1.5px solid #FDA4AF; text-align: center;">
                <div style="font-size: 20px; font-weight: bold; color: #BE123C; margin-bottom: 6px;">
                  ❌ Order #${data.orderNumber || data.orderId} Has Been Cancelled
                </div>
                <div style="font-size: 13px; color: #9F1239; line-height: 1.5;">
                  We regret to inform you that your order has been cancelled by our store management. Below are the complete cancellation details and refund status.
                </div>
              </td>
            </tr>

            <!-- Content Area -->
            <tr>
              <td style="padding: 24px 28px 30px 28px;">
                
                <!-- Reason for Cancellation Box -->
                <div style="background-color: #FFF8E7; border: 1.5px dashed #E6C184; border-radius: 14px; padding: 18px 20px; margin-bottom: 24px;">
                  <div style="font-size: 11px; font-weight: bold; text-transform: uppercase; color: #962854; letter-spacing: 1.5px; margin-bottom: 6px;">
                    📋 Reason for Cancellation
                  </div>
                  <div style="font-size: 15px; font-weight: 600; color: #1C0D0A; line-height: 1.5; font-style: italic;">
                    "${data.cancellationReason || "Cancelled by store management"}"
                  </div>
                </div>

                <!-- Payment & Refund Details Section -->
                ${
                  !isCod
                    ? `
                <!-- Online Paid / Razorpay Refund Box -->
                <div style="background-color: #F0FDF4; border: 1.5px solid #86EFAC; border-radius: 14px; padding: 20px 22px; margin-bottom: 24px;">
                  <div style="font-size: 12px; font-weight: bold; text-transform: uppercase; color: #166534; letter-spacing: 1.5px; margin-bottom: 12px;">
                    💳 Refund Information
                  </div>
                  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="font-size: 13px; color: #1C0D0A; line-height: 1.9;">
                    <tr>
                      <td style="color: #4B5563;">Original Payment Mode:</td>
                      <td style="font-weight: bold; text-align: right; color: #1C0D0A;">Online Prepaid (${data.paymentMethod || "Razorpay / UPI / Cards"})</td>
                    </tr>
                    <tr>
                      <td style="color: #4B5563;">Refund Amount:</td>
                      <td style="font-weight: 800; color: #15803D; font-size: 16px; text-align: right;">₹${data.totalAmount.toFixed(2)}</td>
                    </tr>
                    <tr>
                      <td style="color: #4B5563;">Refund Status:</td>
                      <td style="font-weight: bold; color: #15803D; text-align: right;">
                        ${data.refundStatus === "REFUNDED" ? "✅ Successfully Initiated via Razorpay" : "✅ Refund Initiated"}
                      </td>
                    </tr>
                    ${
                      data.refundId
                        ? `
                    <tr>
                      <td style="color: #4B5563;">Gateway Refund ID:</td>
                      <td style="font-family: monospace; font-weight: bold; text-align: right; color: #1F2937;">${data.refundId}</td>
                    </tr>
                    `
                        : ""
                    }
                  </table>

                  <!-- Prominent Refund Timing Box -->
                  <div style="margin-top: 14px; padding: 14px 16px; background-color: #DCFCE7; border-radius: 10px; border-left: 4px solid #16A34A;">
                    <strong style="color: #14532D; font-size: 13px; display: block; margin-bottom: 5px;">
                      ⏱️ Refund Timing &amp; Bank Settlement:
                    </strong>
                    <p style="margin: 0; font-size: 12.5px; color: #166534; line-height: 1.6;">
                      Your full refund of <strong>₹${data.totalAmount.toFixed(2)}</strong> has been initiated back to your original source account (UPI / Bank Account / Card). According to Reserve Bank of India (RBI) and banking gateway standard settlement cycles, the funds will be credited to your account within <strong>5 to 7 business days</strong>.
                    </p>
                  </div>
                </div>
                `
                    : `
                <!-- COD Notice Box -->
                <div style="background-color: #F8FAFC; border: 1.5px solid #CBD5E1; border-radius: 14px; padding: 18px 20px; margin-bottom: 24px;">
                  <div style="font-size: 12px; font-weight: bold; text-transform: uppercase; color: #475569; letter-spacing: 1.5px; margin-bottom: 8px;">
                    💵 Payment Status
                  </div>
                  <div style="font-size: 13px; color: #1C0D0A; line-height: 1.6;">
                    <strong>Payment Method:</strong> Cash on Delivery (COD)<br />
                    <strong>Order Amount:</strong> ₹${data.totalAmount.toFixed(2)}<br />
                    <span style="color: #64748B; font-size: 12px; display: inline-block; margin-top: 6px;">
                      ℹ️ Since this order was scheduled under Cash on Delivery, no payment was collected from you, and therefore no refund is required.
                    </span>
                  </div>
                </div>
                `
                }

                <!-- Customer & Order Summary Grid -->
                <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 22px;">
                  <tr>
                    <td width="50%" style="vertical-align: top; padding-right: 10px;">
                      <div style="background-color: #FAF5EE; padding: 14px; border-radius: 12px; border: 1px solid #E6DBCE;">
                        <span style="font-size: 11px; font-weight: bold; text-transform: uppercase; color: #962854; letter-spacing: 1px; display: block; margin-bottom: 6px;">
                          👤 Customer Info
                        </span>
                        <div style="font-size: 12.5px; color: #1C0D0A; line-height: 1.6;">
                          <strong>${data.customerName}</strong><br />
                          ${data.customerPhone ? `Phone: ${data.customerPhone}<br />` : ""}
                          Email: ${data.customerEmail}
                        </div>
                      </div>
                    </td>
                    <td width="50%" style="vertical-align: top; padding-left: 10px;">
                      <div style="background-color: #FAF5EE; padding: 14px; border-radius: 12px; border: 1px solid #E6DBCE;">
                        <span style="font-size: 11px; font-weight: bold; text-transform: uppercase; color: #962854; letter-spacing: 1px; display: block; margin-bottom: 6px;">
                          📦 Order Summary
                        </span>
                        <div style="font-size: 12.5px; color: #1C0D0A; line-height: 1.6;">
                          Order #: <strong style="color: #962854;">#${data.orderNumber || data.orderId}</strong><br />
                          Total: <strong>₹${data.totalAmount.toFixed(2)}</strong><br />
                          Status: <span style="background-color: #FFE4E6; color: #BE123C; padding: 1px 6px; border-radius: 4px; font-weight: bold; font-size: 11px;">CANCELLED</span>
                        </div>
                      </div>
                    </td>
                  </tr>
                </table>

                ${
                  itemsHtml
                    ? `
                <!-- Ordered Items Table Header -->
                <h3 style="margin: 0 0 10px 0; font-size: 15px; font-weight: bold; color: #5B1E38; font-family: Georgia, serif;">
                  🎂 Cancelled Items
                </h3>

                <!-- Items Table -->
                <table width="100%" border="0" cellspacing="0" cellpadding="0" style="border-collapse: collapse; border: 1px solid #E6DBCE; border-radius: 12px; overflow: hidden; margin-bottom: 24px;">
                  <thead>
                    <tr style="background-color: #962854; color: #FFFFFF;">
                      <th align="left" style="padding: 10px 14px; font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">Item</th>
                      <th align="center" style="padding: 10px 14px; font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">Qty</th>
                      <th align="right" style="padding: 10px 14px; font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">Price</th>
                      <th align="right" style="padding: 10px 14px; font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${itemsHtml}
                  </tbody>
                </table>
                `
                    : ""
                }

                <!-- Support Helpline Banner -->
                <div style="background-color: #E8F5E9; border: 1px solid #A5D6A7; border-radius: 12px; padding: 16px; text-align: center;">
                  <span style="font-size: 13.5px; font-weight: bold; color: #2E7D32; display: block; margin-bottom: 4px;">
                    💬 Questions or Need to Place a Replacement Order?
                  </span>
                  <p style="margin: 0; font-size: 12px; color: #1B5E20; line-height: 1.5;">
                    Contact our bakery team directly on WhatsApp or Call: <strong>+91 96558 88829</strong> / <strong>+91 84893 24697</strong> / <strong>+91 73737 37810</strong>. We are always ready to assist you!
                  </p>
                </div>

              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="background-color: #1C0D0A; padding: 22px 28px; text-align: center; color: #D8C3B3; font-size: 12px;">
                <p style="margin: 0 0 4px 0; font-weight: bold; color: #FFFFFF; font-size: 13px;">
                  Lollipop The Cake Shop · Handcrafted Fresh Daily
                </p>
                <p style="margin: 0 0 4px 0;">
                  Trichy Branches: Sanjeevi Nagar &amp; Andar Veedhi
                </p>
                <p style="margin: 0; color: #E6C184;">
                  Website: <a href="https://www.lollipopcakeshop.in" style="color: #E6C184; text-decoration: none;">www.lollipopcakeshop.in</a>
                </p>
              </td>
            </tr>

          </table>
        </td>
      </tr>
    </table>
  </body>
  </html>
  `;
}

/**
 * Send Order Cancelled Email to customer with reason, refund explanation & helpline (No invoice attached)
 */
export async function sendOrderCancelledEmail(
  data: OrderCancelledEmailData
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const toAddress = data.customerEmail?.trim();
    if (!toAddress || !toAddress.includes("@")) {
      console.warn(`⚠️ [Email Service] Skipping cancellation email: invalid customer email "${toAddress}" for Order ${data.orderId}`);
      return { success: false, error: "Invalid recipient email address" };
    }

    const smtpUser = (process.env.SMTP_USER || "").trim();
    let fromAddress = process.env.EMAIL_FROM?.trim();
    if (!fromAddress || !fromAddress.includes("@")) {
      const fallbackEmail = smtpUser || process.env.INITIAL_ADMIN_EMAIL || "orders@lollipopcakeshop.in";
      fromAddress = `"Lollipop Cake Shop" <${fallbackEmail}>`;
    }

    const htmlContent = generateOrderCancelledHtml(data);
    const textContent = generateOrderCancelledText(data);

    const mailOptions = {
      from: fromAddress,
      to: toAddress,
      replyTo: smtpUser || undefined,
      subject: `❌ Order #${data.orderNumber || data.orderId} Cancelled - Lollipop Cake Shop`,
      text: textContent,
      html: htmlContent,
      attachments: [], // No invoice attached on cancellation
    };

    console.log(`📧 [Email Service] Sending cancellation email to ${toAddress} for Order ${data.orderNumber || data.orderId}...`);

    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
      console.log(`ℹ️ [Email Test Mode] SMTP credentials not set. Simulated cancellation email to ${toAddress}.`);
      return { success: true, messageId: `test-cancelled-simulated-${data.orderId}` };
    }

    const transporter = getTransporter();
    const info = await transporter.sendMail(mailOptions);
    console.log(`✅ [Email Service] Sent cancellation email successfully! Message ID: ${info.messageId}`);
    return { success: true, messageId: info.messageId };
  } catch (error: any) {
    console.error("❌ [Email Service Error] Failed to send cancellation email:", error?.message || error);
    return { success: false, error: error?.message || "Email sending failed" };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. CUSTOM / 1ST BIRTHDAY / WEDDING CAKE REQUEST EMAIL TO BAKERY ADMIN
// ─────────────────────────────────────────────────────────────────────────────

export interface CustomCakeRequestEmailData {
  requestId: string;
  customType: "FIRST_BIRTHDAY" | "WEDDING" | "CUSTOMIZED" | string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  cakeName?: string;
  flavorPreference: string;
  isEggless: boolean;
  tierOrWeight: string;
  description?: string;
  referenceImageUrl?: string;
  requestedDate?: string;
  addressOrSlot?: string;
}

function escapeHtml(str: string | undefined | null): string {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getCustomTypeLabel(type: string): string {
  switch (type) {
    case "FIRST_BIRTHDAY":
      return "1st Birthday Cake";
    case "WEDDING":
      return "Wedding Cake";
    default:
      return "Customized Cake";
  }
}

export async function sendCustomCakeRequestEmail(
  data: CustomCakeRequestEmailData
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const adminEmail = "trichylollipop@gmail.com";
  const typeLabel = getCustomTypeLabel(data.customType);
  const fullImageUrl = data.referenceImageUrl
    ? data.referenceImageUrl.startsWith("http")
      ? data.referenceImageUrl
      : `${SITE_URL}${data.referenceImageUrl.startsWith("/") ? "" : "/"}${encodeURI(data.referenceImageUrl)}`
    : "";

  const subject = `🎂 New ${typeLabel} Request #${data.requestId} from ${data.customerName}`;

  const textContent = `NEW ${typeLabel.toUpperCase()} REQUEST — LOLLIPOP CAKE SHOP
============================================================
Request ID:      #${data.requestId}
Category:        ${typeLabel}
Customer Name:   ${data.customerName}
Customer Phone:  ${data.customerPhone}
Customer Email:  ${data.customerEmail || "Not provided"}
------------------------------------------------------------
${data.cakeName ? `Cake / Purpose:  ${data.cakeName}\n` : ""}Egg / Eggless:   ${data.isEggless ? "Eggless" : "With Egg"}
Flavour:         ${data.flavorPreference}
Budget / Size:   ${data.tierOrWeight}
Delivery Date:   ${data.requestedDate || "Flexible"}
Address / Slot:  ${data.addressOrSlot || "Not specified"}
Description:     ${data.description || "None"}
${fullImageUrl ? `Cake Photo URL:  ${fullImageUrl}\n` : ""}============================================================
View and manage this request in your Admin Panel: ${SITE_URL}/admin`;

  const htmlContent = `
  <!DOCTYPE html>
  <html lang="en">
  <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
  <body style="margin:0;padding:0;background-color:#FAF8F5;font-family:'Segoe UI',Arial,sans-serif;color:#1C0D0A;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;background-color:#FAF8F5;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#FFFFFF;border-radius:16px;border:1px solid #E6DBCE;overflow:hidden;">
            <tr>
              <td style="background:#802B52;padding:22px 28px;text-align:center;color:#FFFFFF;">
                <p style="margin:0;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#FFD6E6;font-weight:700;">Lollipop Cake Shop • Admin Alert</p>
                <h1 style="margin:6px 0 0 0;font-size:22px;font-weight:700;">New ${typeLabel} Request</h1>
                <p style="margin:4px 0 0 0;font-size:13px;color:#FCE7F3;">Request #${data.requestId}</p>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 28px;">
                ${
                  fullImageUrl
                    ? `<div style="text-align:center;margin-bottom:20px;">
                        <img src="${fullImageUrl}" alt="Requested Cake" style="max-width:100%;max-height:280px;border-radius:12px;border:1px solid #E6DBCE;object-fit:cover;" />
                        <p style="margin:6px 0 0 0;font-size:11px;color:#7A6B72;">Requested Cake Reference Photo</p>
                      </div>`
                    : ""
                }
                <table width="100%" cellspacing="0" cellpadding="8" style="border-collapse:collapse;font-size:13.5px;">
                  <tr style="border-bottom:1px solid #F0E6DE;"><td style="color:#7A6B72;width:38%;font-weight:600;">Customer Name</td><td style="font-weight:700;color:#1C0D0A;">${escapeHtml(data.customerName)}</td></tr>
                  <tr style="border-bottom:1px solid #F0E6DE;"><td style="color:#7A6B72;font-weight:600;">Phone</td><td style="font-weight:700;color:#802B52;">${escapeHtml(data.customerPhone)}</td></tr>
                  ${data.customerEmail ? `<tr style="border-bottom:1px solid #F0E6DE;"><td style="color:#7A6B72;font-weight:600;">Email</td><td>${escapeHtml(data.customerEmail)}</td></tr>` : ""}
                  <tr style="border-bottom:1px solid #F0E6DE;"><td style="color:#7A6B72;font-weight:600;">Category</td><td><strong>${escapeHtml(typeLabel)}</strong></td></tr>
                  ${data.cakeName ? `<tr style="border-bottom:1px solid #F0E6DE;"><td style="color:#7A6B72;font-weight:600;">Cake / Purpose</td><td>${escapeHtml(data.cakeName)}</td></tr>` : ""}
                  <tr style="border-bottom:1px solid #F0E6DE;"><td style="color:#7A6B72;font-weight:600;">Egg / Eggless</td><td>${data.isEggless ? "Eggless" : "With Egg"}</td></tr>
                  <tr style="border-bottom:1px solid #F0E6DE;"><td style="color:#7A6B72;font-weight:600;">Flavour Variety</td><td>${escapeHtml(data.flavorPreference)}</td></tr>
                  <tr style="border-bottom:1px solid #F0E6DE;"><td style="color:#7A6B72;font-weight:600;">Budget / Weight</td><td><strong>${escapeHtml(data.tierOrWeight)}</strong></td></tr>
                  <tr style="border-bottom:1px solid #F0E6DE;"><td style="color:#7A6B72;font-weight:600;">Delivery Date</td><td>${escapeHtml(data.requestedDate || "Flexible")}</td></tr>
                  ${data.addressOrSlot ? `<tr style="border-bottom:1px solid #F0E6DE;"><td style="color:#7A6B72;font-weight:600;">Address / Slot</td><td>${escapeHtml(data.addressOrSlot)}</td></tr>` : ""}
                  ${data.description ? `<tr><td style="color:#7A6B72;font-weight:600;vertical-align:top;">Notes / Description</td><td>${escapeHtml(data.description)}</td></tr>` : ""}
                </table>
                <div style="text-align:center;margin-top:24px;">
                  <a href="${SITE_URL}/admin" style="display:inline-block;background:#802B52;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:13px;padding:12px 24px;border-radius:10px;">Open Admin Panel</a>
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
  </html>`;

  try {
    const smtpUser = (process.env.SMTP_USER || "").trim();
    let fromAddress = process.env.EMAIL_FROM?.trim();
    if (!fromAddress || !fromAddress.includes("@")) {
      const fallbackEmail = smtpUser || process.env.INITIAL_ADMIN_EMAIL || "orders@lollipopcakeshop.in";
      fromAddress = `"Lollipop Cake Shop" <${fallbackEmail}>`;
    }

    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
      console.log(`ℹ️ [Email Test Mode] Simulated custom cake request email to ${adminEmail} (#${data.requestId}).`);
      return { success: true, messageId: `test-custom-req-${data.requestId}` };
    }

    const transporter = getTransporter();
    const info = await transporter.sendMail({
      from: fromAddress,
      to: adminEmail,
      replyTo: data.customerEmail?.trim() || smtpUser || undefined,
      subject,
      text: textContent,
      html: htmlContent,
    });
    console.log(`✅ [Email Service] Sent custom cake request email to ${adminEmail}! Message ID: ${info.messageId}`);
    return { success: true, messageId: info.messageId };
  } catch (error: any) {
    console.error("❌ [Email Service Error] Failed to send custom cake request email:", error?.message || error);
    return { success: false, error: error?.message || "Email sending failed" };
  }
}

export interface CustomCakeStatusEmailData {
  requestId: string;
  customType: string;
  customerName: string;
  customerEmail: string;
  cakeName?: string;
  flavorPreference: string;
  isEggless: boolean;
  customerBudget: string;
  status: "CONFIRMED" | "QUOTED" | "CANCELLED" | string;
  quotedPrice?: number | null;
  adminNotes?: string;
}

export async function sendCustomCakeStatusEmail(
  data: CustomCakeStatusEmailData
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const toAddress = data.customerEmail?.trim();
  if (!toAddress || !toAddress.includes("@") || toAddress === "not-provided@lollipopcakeshop.in") {
    return { success: false, error: "No valid customer email on request" };
  }

  const typeLabel = getCustomTypeLabel(data.customType);
  const isApproved = data.status === "CONFIRMED";
  const isQuoted = data.status === "QUOTED";
  const isRejected = data.status === "CANCELLED";

  const statusHeading = isApproved
    ? "Your Cake Request is Approved!"
    : isQuoted
    ? "Updated Budget Quote for Your Cake"
    : isRejected
    ? "Update on Your Cake Request (Cancelled)"
    : `Cake Request Status: ${data.status}`;

  const statusBadgeColor = isApproved
    ? "#15803D"
    : isQuoted
    ? "#B45309"
    : isRejected
    ? "#B91C1C"
    : "#802B52";

  const subject = isApproved
    ? `✅ Approved: ${typeLabel} Request #${data.requestId} - Lollipop Cake Shop`
    : isQuoted
    ? `💰 New Budget Quote (₹${data.quotedPrice}) for #${data.requestId} - Lollipop Cake Shop`
    : isRejected
    ? `❌ Request #${data.requestId} Update - Lollipop Cake Shop`
    : `🎂 Update on Cake Request #${data.requestId} - Lollipop Cake Shop`;

  const textContent = `LOLLIPOP CAKE SHOP — ${statusHeading.toUpperCase()}
============================================================
Dear ${data.customerName},

Here is the latest update on your ${typeLabel} request (#${data.requestId}):

Status:          ${isApproved ? "APPROVED" : isQuoted ? "NEW BUDGET ASSIGNED" : isRejected ? "CANCELLED / REJECTED" : data.status}
Cake / Purpose:  ${data.cakeName || typeLabel}
Egg / Eggless:   ${data.isEggless ? "Eggless" : "With Egg"}
Flavour:         ${data.flavorPreference}
Your Budget:     ${data.customerBudget}
${data.quotedPrice !== null && data.quotedPrice !== undefined ? `Assigned Budget: Rs. ${Number(data.quotedPrice).toLocaleString("en-IN")}\n` : ""}${data.adminNotes ? `Bakery Message:  ${data.adminNotes}\n` : ""}
------------------------------------------------------------
For any questions or to confirm your order, call or WhatsApp us at:
+91 84893 24697 / +91 96558 88829
Email: trichylollipop@gmail.com
Website: ${SITE_URL}`;

  const htmlContent = `
  <!DOCTYPE html>
  <html lang="en">
  <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
  <body style="margin:0;padding:0;background-color:#FAF8F5;font-family:'Segoe UI',Arial,sans-serif;color:#1C0D0A;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;background-color:#FAF8F5;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#FFFFFF;border-radius:16px;border:1px solid #E6DBCE;overflow:hidden;">
            <tr>
              <td style="background:${statusBadgeColor};padding:22px 28px;text-align:center;color:#FFFFFF;">
                <p style="margin:0;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;opacity:0.9;font-weight:700;">Lollipop Cake Shop • Request #${data.requestId}</p>
                <h1 style="margin:6px 0 0 0;font-size:21px;font-weight:700;">${statusHeading}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 28px;font-size:14px;line-height:1.6;">
                <p style="margin:0 0 16px 0;">Dear <strong>${escapeHtml(data.customerName)}</strong>,</p>
                <p style="margin:0 0 18px 0;color:#4A3E39;">
                  ${
                    isApproved
                      ? "Great news! Our bakery team has approved your cake request and is ready to prepare it for your celebration."
                      : isQuoted
                      ? "Our master bakers have reviewed your cake request and assigned an updated budget quote below."
                      : isRejected
                      ? "We regret to inform you that we are unable to fulfill this cake request at this time."
                      : "Your cake request status has been updated."
                  }
                </p>
                <table width="100%" cellspacing="0" cellpadding="8" style="border-collapse:collapse;font-size:13.5px;background:#FAF5EE;border-radius:10px;">
                  <tr style="border-bottom:1px solid #E6DBCE;"><td style="color:#7A6B72;width:40%;font-weight:600;">Cake / Category</td><td style="font-weight:700;">${escapeHtml(data.cakeName || typeLabel)}</td></tr>
                  <tr style="border-bottom:1px solid #E6DBCE;"><td style="color:#7A6B72;font-weight:600;">Egg / Eggless</td><td>${data.isEggless ? "Eggless" : "With Egg"}</td></tr>
                  <tr style="border-bottom:1px solid #E6DBCE;"><td style="color:#7A6B72;font-weight:600;">Flavour</td><td>${escapeHtml(data.flavorPreference)}</td></tr>
                  <tr style="border-bottom:1px solid #E6DBCE;"><td style="color:#7A6B72;font-weight:600;">Your Budget</td><td>${escapeHtml(data.customerBudget)}</td></tr>
                  ${
                    data.quotedPrice !== null && data.quotedPrice !== undefined
                      ? `<tr style="border-bottom:1px solid #E6DBCE;"><td style="color:#7A6B72;font-weight:600;">Assigned Budget</td><td style="font-weight:700;color:#802B52;font-size:15px;">₹${Number(data.quotedPrice).toLocaleString("en-IN")}</td></tr>`
                      : ""
                  }
                  ${
                    data.adminNotes
                      ? `<tr><td style="color:#7A6B72;font-weight:600;vertical-align:top;">Bakery Message</td><td style="color:#1C0D0A;">${escapeHtml(data.adminNotes)}</td></tr>`
                      : ""
                  }
                </table>
                <p style="margin:20px 0 0 0;font-size:12.5px;color:#5C524E;">
                  Need to discuss further? Call or WhatsApp us at <strong>+91 84893 24697</strong> / <strong>+91 96558 88829</strong>.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
  </html>`;

  try {
    const smtpUser = (process.env.SMTP_USER || "").trim();
    let fromAddress = process.env.EMAIL_FROM?.trim();
    if (!fromAddress || !fromAddress.includes("@")) {
      const fallbackEmail = smtpUser || process.env.INITIAL_ADMIN_EMAIL || "orders@lollipopcakeshop.in";
      fromAddress = `"Lollipop Cake Shop" <${fallbackEmail}>`;
    }

    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
      console.log(`ℹ️ [Email Test Mode] Simulated status email to ${toAddress} (${data.status}).`);
      return { success: true, messageId: `test-status-${data.requestId}` };
    }

    const transporter = getTransporter();
    const info = await transporter.sendMail({
      from: fromAddress,
      to: toAddress,
      replyTo: "trichylollipop@gmail.com",
      subject,
      text: textContent,
      html: htmlContent,
    });
    console.log(`✅ [Email Service] Sent custom cake status email to ${toAddress}! Message ID: ${info.messageId}`);
    return { success: true, messageId: info.messageId };
  } catch (error: any) {
    console.error("❌ [Email Service Error] Failed to send custom cake status email:", error?.message || error);
    return { success: false, error: error?.message || "Email sending failed" };
  }
}
