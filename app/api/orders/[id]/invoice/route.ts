import { NextRequest, NextResponse } from "next/server";
import { orderStore } from "@/lib/orders";
import { generateInvoiceHtml, generateInvoicePdf } from "@/lib/invoice";
import { rateLimit } from "@/lib/rate-limit";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { verifyOrderAccessToken } from "@/lib/order-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const limiter = rateLimit(req, { limit: 30, windowMs: 60000, endpointKey: "order-invoice" });
  if (!limiter.allowed && limiter.response) {
    return limiter.response;
  }

  try {
    const { id } = await params;
    const orderId = decodeURIComponent(id);
    const { searchParams } = new URL(req.url);
    const token = searchParams.get("token") || req.headers.get("x-order-token");
    const isAdmin = Boolean(await getAuthenticatedAdmin(req));
    if (!isAdmin && !verifyOrderAccessToken(orderId, token)) {
      return new NextResponse("Unauthorized", { status: 403 });
    }
    const order = await orderStore.get(orderId);

    if (!order) {
      return new NextResponse(
        `<!DOCTYPE html><html><body style="font-family: sans-serif; text-align: center; padding: 50px;">
          <h2>Order Not Found</h2>
          <p>We could not locate an order with ID: <strong>${orderId}</strong>.</p>
          <a href="/" style="display:inline-block; margin-top:20px; color:#802B52;">Return to Home</a>
        </body></html>`,
        { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } }
      );
    }

    const isDownload = searchParams.get("download") === "1";
    const format = searchParams.get("format");

    // Allow explicit HTML format only if specifically asked via ?format=html
    if (format === "html") {
      const isPrint = searchParams.get("print") === "1";
      const html = generateInvoiceHtml(order, { autoPrint: isPrint });
      const headers: Record<string, string> = {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-cache, no-store, must-revalidate",
      };
      if (isDownload) {
        headers["Content-Disposition"] = `attachment; filename="Lollipop-Invoice-${order.id}.html"`;
      }
      return new NextResponse(html, { headers });
    }

    // Default: Professional Official PDF Tax Invoice
    const pdfBytes = generateInvoicePdf(order);
    const disposition = isDownload ? "attachment" : "inline";

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${disposition}; filename="Lollipop-Invoice-${order.id}.pdf"`,
        "Content-Length": String(pdfBytes.byteLength),
        "Cache-Control": "private, no-cache, no-store, must-revalidate",
      },
    });
  } catch (error: any) {
    console.error("[GET /api/orders/[id]/invoice] Error:", error);
    return new NextResponse("Failed to generate invoice", { status: 500 });
  }
}

