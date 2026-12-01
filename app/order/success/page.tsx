"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import type { Order } from "@/types";

function SuccessContent() {
  const params = useSearchParams();
  const orderId = params.get("orderId");
  const queryToken = params.get("token");
  const queryPaymentId = params.get("paymentId");
  const [order, setOrder] = useState<Order | null>(null);
  const [accessToken, setAccessToken] = useState<string>(queryToken || "");
  const [loading, setLoading] = useState(true);
  const [reconciling, setReconciling] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [copied, setCopied] = useState(false);
  const [autoDownloaded, setAutoDownloaded] = useState(false);
  const downloadedRef = useRef(false);
  const reconciledRef = useRef(false);

  const transactionId = order?.razorpayPaymentId || queryPaymentId || undefined;
  const isCod = order?.paymentMethod === "COD";
  const isConfirmedPaid = Boolean(
    order && (isCod || order.paymentStatus === "PAID")
  );
  const isPaymentFailed = Boolean(order && !isCod && order.paymentStatus === "PAYMENT_FAILED");
  const isPaymentPending = Boolean(
    order && !isCod && !isConfirmedPaid && !isPaymentFailed
  );

  async function fetchOrderStatus(tok: string) {
    if (!orderId) return null;
    const tokenQuery = tok ? `?token=${encodeURIComponent(tok)}` : "";
    const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}${tokenQuery}`, {
      cache: "no-store",
    });
    if (res.status === 403 || res.status === 401) {
      setAccessDenied(true);
      return null;
    }
    const data = await res.json();
    if (data.success && data.order) {
      setOrder(data.order);
      return data.order as Order;
    }
    return null;
  }

  async function handleReconcile(tok = accessToken) {
    if (!orderId) return;
    setReconciling(true);
    try {
      const res = await fetch("/api/razorpay/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, accessToken: tok }),
      });
      if (res.ok) {
        await fetchOrderStatus(tok);
      }
    } finally {
      setReconciling(false);
    }
  }

  useEffect(() => {
    if (!orderId) {
      setLoading(false);
      return;
    }
    let resolvedToken = queryToken || "";
    if (!resolvedToken) {
      try {
        const raw = localStorage.getItem("lollipop_pending_payment");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.orderId === orderId && parsed?.accessToken) {
            resolvedToken = parsed.accessToken;
          }
        }
      } catch {}
    }
    setAccessToken(resolvedToken);

    fetchOrderStatus(resolvedToken)
      .then(async (loaded) => {
        if (
          loaded &&
          loaded.paymentMethod !== "COD" &&
          loaded.paymentStatus !== "PAID" &&
          loaded.paymentStatus !== "PAYMENT_FAILED" &&
          !reconciledRef.current
        ) {
          reconciledRef.current = true;
          await handleReconcile(resolvedToken);
        }
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, queryToken]);

  // Auto-download PDF receipt ONLY once order is confirmed/paid
  useEffect(() => {
    if (!order || !isConfirmedPaid || downloadedRef.current) return;
    downloadedRef.current = true;
    let cancelled = false;

    const triggerDownload = async () => {
      const tokParam = accessToken ? `&token=${encodeURIComponent(accessToken)}` : "";
      const invoiceUrl = `/api/orders/${encodeURIComponent(order.id)}/invoice?download=1${tokParam}`;
      const filename = `Lollipop-Invoice-${order.id}.pdf`;
      try {
        const res = await fetch(invoiceUrl, { cache: "no-store" });
        if (!res.ok) throw new Error("Failed to fetch invoice PDF");
        const blob = await res.blob();
        if (cancelled) return;
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = blobUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
        setAutoDownloaded(true);
      } catch {
        if (cancelled) return;
        const link = document.createElement("a");
        link.href = invoiceUrl;
        link.setAttribute("download", filename);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setAutoDownloaded(true);
      }
    };

    const timer = setTimeout(() => {
      void triggerDownload();
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [order, isConfirmedPaid, accessToken]);

  function copyOtp() {
    if (!order?.deliveryOtp) return;
    navigator.clipboard.writeText(order.deliveryOtp);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  function handleManualDownload() {
    if (!order) return;
    const tokParam = accessToken ? `&token=${encodeURIComponent(accessToken)}` : "";
    window.location.href = `/api/orders/${encodeURIComponent(order.id)}/invoice?download=1${tokParam}`;
  }

  function handlePrintInvoice() {
    if (!order) return;
    const tokParam = accessToken ? `?token=${encodeURIComponent(accessToken)}` : "";
    window.open(`/api/orders/${encodeURIComponent(order.id)}/invoice${tokParam}`, "_blank");
  }

  return (
    <div className="bg-[#FAF5EE] min-h-screen py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        
        {/* Banner Card */}
        {accessDenied ? (
          <div className="bg-white rounded-3xl border border-rose-200 p-8 shadow-xl text-center space-y-4">
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#1C0D0A]">
              Order Access Restricted
            </h1>
            <p className="text-sm text-[#5C524E]">
              Please open this order confirmation from the device and browser used during checkout.
            </p>
            <Link href="/" className="btn-primary inline-flex py-3 px-6 text-xs font-bold uppercase tracking-wider">
              Return Home
            </Link>
          </div>
        ) : isPaymentPending ? (
          <div className="bg-white rounded-3xl border border-amber-300 p-8 shadow-xl text-center space-y-4">
            <div className="w-20 h-20 bg-amber-100 border border-amber-300 rounded-full flex items-center justify-center mx-auto text-3xl text-amber-700">
              ⏳
            </div>
            <div>
              <span className="inline-block bg-amber-50 text-amber-800 border border-amber-200 font-mono text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider mb-2">
                Order ID: {orderId}
              </span>
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#1C0D0A]">
                Payment Verification in Progress
              </h1>
              <p className="text-sm text-[#5C524E] mt-1 max-w-md mx-auto">
                Payment verification in progress. Please do not pay again. If you just completed payment in Google Pay or UPI, click below to check the latest status.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleReconcile()}
              disabled={reconciling}
              className="btn-primary inline-flex items-center gap-2 py-3 px-6 text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              {reconciling ? "Checking Razorpay Status..." : "Check Payment Status"}
            </button>
          </div>
        ) : isPaymentFailed ? (
          <div className="bg-white rounded-3xl border border-rose-300 p-8 shadow-xl text-center space-y-4">
            <div className="w-20 h-20 bg-rose-100 border border-rose-300 rounded-full flex items-center justify-center mx-auto text-3xl text-rose-700">
              ✕
            </div>
            <div>
              <span className="inline-block bg-rose-50 text-rose-800 border border-rose-200 font-mono text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider mb-2">
                Order ID: {orderId}
              </span>
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#1C0D0A]">
                Payment Not Completed
              </h1>
              <p className="text-sm text-[#5C524E] mt-1">
                Your previous payment attempt failed. You can safely retry payment for this order.
              </p>
            </div>
            <Link
              href={`/order/failed?orderId=${encodeURIComponent(orderId || "")}${accessToken ? `&token=${encodeURIComponent(accessToken)}` : ""}`}
              className="btn-primary inline-flex items-center gap-2 py-3 px-6 text-xs font-bold uppercase tracking-wider"
            >
              Retry Payment
            </Link>
          </div>
        ) : (
        <div className="bg-white rounded-3xl border border-[#E6C184]/40 p-8 shadow-xl text-center space-y-4">
          <div className="w-20 h-20 bg-emerald-100 border border-emerald-300 rounded-full flex items-center justify-center mx-auto text-4xl shadow-inner text-emerald-600">
            ✓
          </div>
          <div>
            <div className="flex flex-wrap items-center justify-center gap-2 mb-2">
              <span className="inline-block bg-[#802B52]/10 text-[#802B52] border border-[#802B52]/20 font-mono text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">
                Order ID: {orderId || "Confirmed"}
              </span>
              {transactionId && (
                <span className="inline-block bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono text-xs font-bold px-3 py-1 rounded-full tracking-wider">
                  Txn ID: {transactionId}
                </span>
              )}
            </div>
            <h1 className="font-display font-bold text-3xl sm:text-4xl text-[#1C0D0A]">
              Thank You! Your Order is Confirmed
            </h1>
            <p className="text-sm text-[#5C524E] mt-1">
              Our master pastry chefs are preparing your handcrafted cakes fresh!
            </p>
          </div>

          <div className="bg-[#FAF3EC] rounded-2xl p-4 border border-[#E6C184]/30 text-xs text-[#802B52] font-semibold flex items-center justify-center gap-2">
            <span>
              An official PDF tax invoice receipt with delivery timing details and OTP has been emailed to{" "}
              <strong>{order?.customer?.email || "your email address"}</strong>.
            </span>
          </div>

          {autoDownloaded && (
            <div className="bg-emerald-50 text-emerald-800 rounded-xl p-3 border border-emerald-200 text-xs font-medium flex items-center justify-center gap-2 animate-fade-in">
              <span>Your official PDF invoice has been automatically downloaded to your device!</span>
            </div>
          )}
        </div>
        )}

        {/* Prominent Delivery OTP Card */}
        {order && isConfirmedPaid && (
          <div className="bg-gradient-to-r from-[#FFFDF9] via-[#FFF8EE] to-[#FFFDF9] border-2 border-dashed border-[#D4AF37] rounded-3xl p-6 sm:p-8 shadow-sm text-center relative overflow-hidden">
            <div className="flex items-center justify-center gap-2 mb-2">
              <span className="text-xs uppercase font-extrabold tracking-widest text-[#802B52]">
                Delivery Verification OTP
              </span>
            </div>
            
            <div className="my-2">
              <span className="font-mono text-4xl sm:text-5xl font-black tracking-[8px] text-[#250527] bg-white/90 border border-[#E6DBCE] px-6 py-2.5 rounded-2xl shadow-inner inline-block">
                {order.deliveryOtp || "----"}
              </span>
            </div>

            <p className="text-xs text-[#5C524E] max-w-md mx-auto mt-2 leading-relaxed">
              Please share this <strong>4-digit security code</strong> with your delivery partner upon arrival to confirm handoff.
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={copyOtp}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#802B52] text-white hover:bg-[#601F3E] transition-colors shadow-sm"
              >
                {copied ? "Copied to Clipboard!" : "Copy OTP Code"}
              </button>

              {order.deliveryOtpVerified && (
                <span className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                  ✓ Verified &amp; Delivered
                </span>
              )}
            </div>
          </div>
        )}

        {/* Quick Action Buttons: Download & Print Invoice */}
        {order && isConfirmedPaid && (
          <div className="bg-white rounded-2xl border border-[#E6C184]/40 p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-xs text-[#5C524E] text-center sm:text-left">
              <strong className="text-[#1C0D0A] block">Official PDF Tax Invoice Receipt</strong>
              Includes all pricing breakdowns, GST tax details, and verification OTP.
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={handleManualDownload}
                className="flex-1 sm:flex-initial bg-[#250527] hover:bg-[#4A0E4E] text-white text-xs font-bold py-2.5 px-4 rounded-xl flex items-center justify-center gap-1.5 transition-colors shadow-sm cursor-pointer"
              >
                Download PDF Invoice
              </button>
              <button
                type="button"
                onClick={handlePrintInvoice}
                className="flex-1 sm:flex-initial bg-[#D4AF37] hover:bg-[#C29D26] text-[#250527] text-xs font-bold py-2.5 px-4 rounded-xl flex items-center justify-center gap-1.5 transition-colors shadow-sm cursor-pointer"
              >
                View / Print PDF
              </button>
            </div>
          </div>
        )}

        {/* Order Details Card */}
        {loading ? (
          <div className="bg-white rounded-3xl border border-[#E6C184]/30 p-12 text-center text-sm text-[#7A6B72]">
            <div className="w-8 h-8 border-4 border-[#802B52] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            Fetching real-time order breakdown...
          </div>
        ) : order ? (
          <div className="bg-white rounded-3xl border border-[#E6C184]/40 p-6 sm:p-8 shadow-lg space-y-6">
            
            {/* Grid 1: Summary Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-6 border-b border-[#E6C184]/30">
              <div className="bg-[#FAF5EE] p-4 rounded-2xl border border-[#E6DBCE] space-y-1 text-xs">
                <span className="font-bold text-[#802B52] uppercase tracking-wider block text-[10px] mb-1">
                  Order Information
                </span>
                <div><strong>Order ID:</strong> <span className="font-mono text-[#802B52]">{order.id}</span></div>
                <div><strong>Payment Method:</strong> {order.paymentMethod === "COD" ? "Cash / Pay on Delivery" : "Prepaid Online (Razorpay)"}</div>
                {transactionId && (
                  <div>
                    <strong>Transaction ID:</strong>{" "}
                    <span className="font-mono font-semibold text-[#1C0D0A]">{transactionId}</span>
                  </div>
                )}
                {order.razorpayOrderId && (
                  <div>
                    <strong>Razorpay Order ID:</strong>{" "}
                    <span className="font-mono text-[#5C524E]">{order.razorpayOrderId}</span>
                  </div>
                )}
                <div>
                  <strong>Payment Status:</strong>{" "}
                  <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${order.paymentStatus === "PAID" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                    {order.paymentStatus}
                  </span>
                </div>
              </div>

              <div className="bg-[#FAF5EE] p-4 rounded-2xl border border-[#E6DBCE] space-y-1 text-xs">
                <span className="font-bold text-[#802B52] uppercase tracking-wider block text-[10px] mb-1">
                  Delivery Schedule &amp; Contact
                </span>
                <div><strong>Recipient:</strong> {order.customer.fullName} ({order.customer.phone})</div>
                <div><strong>Delivery Date:</strong> {new Date(order.schedule.date).toLocaleDateString("en-IN", { weekday: "short", year: "numeric", month: "short", day: "numeric" })}</div>
                <div><strong>Time Slot:</strong> <span className="font-bold text-[#802B52]">{order.schedule.timeSlot}</span></div>
                <div><strong>Address:</strong> {order.address.street}, {order.address.city} - {order.address.pincode}</div>
                <div className="mt-2 pt-2 border-t border-[#E6DBCE] text-[11px] text-[#5C524E]">
                  <strong className="text-[#802B52]">Delivery Charge Note:</strong> Delivery charge will be calculated manually at <strong>₹5 per kilometer</strong> from our bakery to your doorstep and payable to the delivery partner upon arrival.
                </div>
              </div>
            </div>

            {/* Custom Notes Section if provided */}
            {(order.cakeMessage || order.specialInstructions) && (
              <div className="bg-[#FFF8E7] p-4 rounded-2xl border border-[#E6C184]/50 space-y-2 text-xs">
                {order.cakeMessage && (
                  <div>
                    <strong className="text-[#802B52]">Custom Message on Cake:</strong>{" "}
                    <span className="italic font-medium text-[#1C0D0A]">&quot;{order.cakeMessage}&quot;</span>
                  </div>
                )}
                {order.specialInstructions && (
                  <div>
                    <strong className="text-[#5B1E38]">Bakery Instructions:</strong>{" "}
                    <span className="text-[#1C0D0A]">{order.specialInstructions}</span>
                  </div>
                )}
              </div>
            )}

            {/* Items Table */}
            <div>
              <h3 className="font-display font-bold text-base text-[#1C0D0A] mb-3">
                Handcrafted Items Ordered
              </h3>
              <div className="space-y-3">
                {order.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 bg-[#FAF5EE] rounded-2xl border border-[#E6DBCE] flex justify-between items-center text-xs"
                  >
                    <div>
                      <div className="font-bold text-sm text-[#1C0D0A]">{item.name}</div>
                      <div className="text-[11px] text-[#7A6B72] mt-0.5 flex items-center gap-2">
                        <span>Variant: <strong>{item.weight}</strong></span>
                        <span>•</span>
                        <span className={item.eggPreference === "eggless" ? "text-emerald-700 font-bold" : "text-amber-700"}>
                          {item.eggPreference === "eggless" ? "Eggless" : "With Egg"}
                        </span>
                      </div>
                      {item.offer && (
                        <div className="text-[11px] text-amber-800 font-bold mt-0.5 inline-flex items-center gap-1">
                          Offer: {item.offer}
                        </div>
                      )}
                      {item.cakeMessage && (
                        <div className="text-[11px] text-[#802B52] italic mt-0.5">
                          Message: &quot;{item.cakeMessage}&quot;
                        </div>
                      )}
                      <div className="text-[11px] text-[#5C524E] mt-0.5">
                        Qty: {item.quantity} × ₹{item.unitPrice}
                      </div>
                    </div>
                    <div className="font-extrabold text-base text-[#802B52]">
                      ₹{item.lineTotal}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Price Breakdown */}
            <div className="bg-[#FAF5EE] p-4 rounded-2xl border border-[#E6DBCE] space-y-2 text-xs text-[#5C524E]">
              <div className="flex justify-between">
                <span>Items Subtotal:</span>
                <span className="font-semibold text-[#1C0D0A]">₹{order.subtotal}</span>
              </div>
              <div className="flex justify-between text-xs text-[#7A6B72]">
                <span>SGST (2.5%):</span>
                <span>₹{order.sgst ?? Math.round(order.subtotal * 0.025)}</span>
              </div>
              <div className="flex justify-between text-xs text-[#7A6B72]">
                <span>CGST (2.5%):</span>
                <span>₹{order.cgst ?? Math.round(order.subtotal * 0.025)}</span>
              </div>
              <div className="flex justify-between text-xs text-[#7A6B72]">
                <span>Total GST (5%):</span>
                <span>₹{order.tax}</span>
              </div>
              <div className="flex justify-between items-center">
                <span>Delivery Charge:</span>
                <span className="text-[#802B52] font-bold text-right">
                  ₹5 / km (Calculated manually by distance)
                </span>
              </div>
              <div className="border-t border-[#E6DBCE] pt-2 mt-2 flex justify-between text-base font-extrabold text-[#802B52]">
                <span>Total Amount:</span>
                <span>₹{order.total}</span>
              </div>
            </div>

          </div>
        ) : null}

        {/* Bottom Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link
            href={order?.id ? `/track-order?orderId=${encodeURIComponent(order.id)}` : "/track-order"}
            className="w-full sm:w-auto bg-[#250527] hover:bg-[#4A0E4E] text-white text-xs font-bold py-3.5 px-6 rounded-xl flex items-center justify-center gap-2 uppercase tracking-wider transition-colors shadow-md text-center"
          >
            Track Order Live
          </Link>
          <Link
            href="/"
            className="btn-primary w-full sm:w-auto py-3.5 px-8 text-xs font-bold uppercase tracking-wider text-center"
          >
            Back to Home Page
          </Link>
          <a
            href="tel:+919489569661"
            className="w-full sm:w-auto bg-[#962854] hover:bg-[#7d1e44] text-white font-bold text-xs py-3.5 px-6 rounded-xl flex items-center justify-center gap-2 uppercase tracking-wider shadow-md"
          >
            Call Store Chef (+91 9489569661)
          </a>
        </div>

      </div>
    </div>
  );
}

export default function OrderSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="py-24 text-center text-sm text-[#9C8B84]">
          Loading Order Confirmation...
        </div>
      }
    >
      <SuccessContent />
    </Suspense>
  );
}
