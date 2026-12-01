"use client";

export interface CakeRequestModalProps {
  mode: "whatsapp" | "submitted" | null;
  requestId?: string | null;
  whatsappUrl?: string;
  onClose: () => void;
}

const BAKERY_PHONES = [
  { label: "+91 84893 24697", href: "tel:+918489324697" },
  { label: "+91 96558 88829", href: "tel:+919655888829" },
  { label: "+91 73737 37810", href: "tel:+917373737810" },
];

export default function CakeRequestModal({
  mode,
  requestId,
  whatsappUrl,
  onClose,
}: CakeRequestModalProps) {
  if (!mode) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="relative max-w-md w-full bg-white rounded-2xl border border-[#EBC9C4] shadow-2xl p-5 sm:p-6 space-y-4 text-[#5A2720]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close popup"
          className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-[#FAF5EE] border border-[#E6DBCE] text-[#802348] hover:bg-[#FFF0F5] flex items-center justify-center text-xs font-bold cursor-pointer"
        >
          ✕
        </button>

        {mode === "whatsapp" ? (
          <>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-xl">info</span>
              </div>
              <div>
                <h3 className="font-display font-bold text-lg text-[#5A2720] leading-tight">
                  Sending via WhatsApp
                </h3>
                <p className="text-[11px] text-[#75534F]">Quick notice before opening WhatsApp</p>
              </div>
            </div>

            <div className="bg-[#FAF5EE] border border-[#E6DBCE] rounded-xl p-3.5 text-xs sm:text-[13px] text-[#5A2720] leading-relaxed space-y-1.5">
              <p>
                <strong>Note:</strong> Uploaded cake images cannot be sent automatically through the WhatsApp text link — only your form details will be pre-filled.
              </p>
              <p className="text-[#75534F] text-[11.5px]">
                If you want to share a photo, you can attach it directly in the WhatsApp chat or use <strong>Submit to Bakery</strong> so your image is saved automatically.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <a
                href={whatsappUrl || "#"}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onClose}
                className="flex-1 bg-[#25D366] hover:bg-[#1EB956] text-white font-bold text-xs sm:text-sm py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 transition-colors"
              >
                <span>Continue to WhatsApp →</span>
              </a>
              <button
                type="button"
                onClick={onClose}
                className="sm:w-28 py-2.5 px-4 rounded-xl border border-[#EBC9C4] text-xs sm:text-sm font-semibold text-[#75534F] hover:bg-[#FAF5EE] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-2xl">check_circle</span>
              </div>
              <div>
                <h3 className="font-display font-bold text-lg text-[#5A2720] leading-tight">
                  Cake Request Submitted!
                </h3>
                {requestId && (
                  <p className="text-xs font-bold text-[#802348]">Request ID #{requestId}</p>
                )}
              </div>
            </div>

            <div className="bg-[#FAF5EE] border border-[#E6DBCE] rounded-xl p-3.5 text-xs sm:text-[13px] text-[#5A2720] leading-relaxed space-y-2">
              <p>
                Thank you! Your cake request and photo have been sent to our bakery team.
              </p>
              <p className="text-[#75534F]">
                We will review your request and contact you through your <strong>mobile number</strong> or <strong>email ID</strong>. Every update (approval, new budget quote, or cancellation) will also be sent directly to your email.
              </p>
            </div>

            <div className="border border-[#EBC9C4] rounded-xl p-3.5 bg-[#FFF9F6] space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#802348]">
                Bakery Contact Numbers (8:00 AM – 10:00 PM)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {BAKERY_PHONES.map((p) => (
                  <a
                    key={p.label}
                    href={p.href}
                    className="flex items-center justify-center gap-1 py-2 px-2 rounded-lg bg-white border border-[#EBC9C4] hover:border-[#802348] text-[11px] font-bold text-[#802348] transition-colors"
                  >
                    <span className="material-symbols-outlined text-xs">call</span>
                    <span>{p.label}</span>
                  </a>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 px-4 rounded-xl bg-[#A71349] hover:bg-[#86103B] text-white font-bold text-xs sm:text-sm transition-colors cursor-pointer"
            >
              Done
            </button>
          </>
        )}
      </div>
    </div>
  );
}
