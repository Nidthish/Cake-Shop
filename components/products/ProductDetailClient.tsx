"use client";

/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Product } from "@/types";
import { useCart } from "@/components/cart/CartProvider";
import { useToast } from "@/components/common/ToastProvider";
import ProductCard from "@/components/products/ProductCard";
import { HeroBackgroundLayers } from "@/components/home/HeroDecorations";
import { is1kgFreeOfferVariant, isInquiryOnlyCategory, sortVariantsAscending } from "@/lib/products";
import { getDummyFallbackImage, getProductCardImage } from "@/lib/dummy-images";
import { getItemPreparationDetails } from "@/lib/preparation-time";
import { SITE_URL } from "@/lib/site";
import CakeRequestModal from "@/components/common/CakeRequestModal";

const WHATSAPP_NUMBER = "918489324697";

const INQUIRY_FLAVOURS = [
  "Black Forest",
  "White Forest",
  "Butter Scotch",
  "Chocolate",
  "Choco Truffle",
  "Red Velvet",
  "Pineapple",
  "Strawberry",
  "Mango",
  "Blueberry",
  "Black Currant",
  "Other (Specify Flavour)",
];

const BUDGET_PRESETS = [
  "₹2,000 – ₹4,000",
  "₹4,000 – ₹7,000",
  "₹7,000 – ₹12,000",
  "₹12,000+",
  "Custom budget",
];

export default function ProductDetailClient({
  product,
  similar,
}: {
  product: Product;
  similar: Product[];
}) {
  const { addItem } = useCart();
  const { showToast } = useToast();
  const router = useRouter();

  const displayImage = getProductCardImage(product);

  const rawVariants = product.variants?.length
    ? product.variants
    : [{ weight: "0.5 kg", price: product.price ?? product.minPrice ?? 0 }];
  const variants = sortVariantsAscending(rawVariants);

  const [variantIdx, setVariantIdx] = useState(() => {
    const halfKgIdx = variants.findIndex(
      (v) =>
        v.weight.toLowerCase().includes("0.5") ||
        v.weight.toLowerCase().includes("500") ||
        v.weight.toLowerCase().includes("1/2") ||
        v.weight.toLowerCase().includes("half")
    );
    return halfKgIdx !== -1 ? halfKgIdx : 0;
  });

  const isCakeCategory = ["cakes", "bento-cake", "wedding-cakes", "first-birthday", "custom-cake"].includes(
    product.category
  );
  const isInquiryOnly = isInquiryOnlyCategory(product.category);
  const catLower = (product.category || "").toLowerCase();
  const isNoEgglessCategory =
    catLower.includes("snack") || catLower.includes("dry") || catLower.includes("bento");
  const showEggPreference =
    !isNoEgglessCategory && (isInquiryOnly || (isCakeCategory && product.egglessAvailable !== false));

  const [eggless, setEggless] = useState<boolean>(() => {
    if (!showEggPreference) return false;
    return product.isEggless !== undefined ? product.isEggless : false;
  });
  const [selectedFlavour, setSelectedFlavour] = useState<string>(INQUIRY_FLAVOURS[0]);
  const [customFlavour, setCustomFlavour] = useState<string>("");
  const [selectedBudget, setSelectedBudget] = useState<string>(BUDGET_PRESETS[0]);
  const [customBudget, setCustomBudget] = useState<string>("");
  const [inquiryName, setInquiryName] = useState<string>("");
  const [inquiryPhone, setInquiryPhone] = useState<string>("");
  const [inquiryEmail, setInquiryEmail] = useState<string>("");
  const [inquiryDate, setInquiryDate] = useState<string>("");
  const [inquiryNotes, setInquiryNotes] = useState<string>("");
  const [submittingInquiry, setSubmittingInquiry] = useState(false);
  const [inquirySuccessId, setInquirySuccessId] = useState<string | null>(null);
  const [modalMode, setModalMode] = useState<"whatsapp" | "submitted" | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [showDeliveryInfo, setShowDeliveryInfo] = useState(false);
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);

  useEffect(() => {
    if (!isImageModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsImageModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isImageModalOpen]);

  const effectiveFlavour =
    selectedFlavour === "Other (Specify Flavour)"
      ? customFlavour.trim() || "Other Custom Flavour"
      : selectedFlavour;

  const effectiveBudget =
    selectedBudget === "Custom budget" && customBudget.trim()
      ? `₹${customBudget.trim().replace(/^₹\s*/, "")}`
      : selectedBudget === "Custom budget"
      ? "Custom budget (To be discussed)"
      : selectedBudget;

  const inquiryWhatsappUrl = useMemo(() => {
    const categoryLabel =
      product.category === "wedding-cakes" ? "Wedding Cake" : "1st Birthday Cake";
    const cakeUrl = `${SITE_URL}/products/${product.id}`;
    const photoUrl = displayImage.startsWith("http")
      ? displayImage
      : `${SITE_URL}${displayImage.startsWith("/") ? "" : "/"}${encodeURI(displayImage)}`;

    const lines = [
      `*${categoryLabel.toUpperCase()} INQUIRY — LOLLIPOP CAKE SHOP*`,
      "---------------------------------------",
      `*Cake Name:* ${product.name}`,
      `*Category:* ${product.categoryName || categoryLabel}`,
      product.productCode ? `*Product Code:* ${product.productCode}` : "",
      `*Egg / Eggless:* ${eggless ? "Eggless" : "With Egg"}`,
      `*Flavour Variety:* ${effectiveFlavour}`,
      `*Budget:* ${effectiveBudget}`,
      `*Cake Link:* ${cakeUrl}`,
      `*Cake Photo:* ${photoUrl}`,
      "---------------------------------------",
      "Hello! I would like to inquire about this cake. Please share availability, weight/tier options, and exact pricing.",
    ].filter(Boolean);

    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`;
  }, [
    product.category,
    product.id,
    product.name,
    product.categoryName,
    product.productCode,
    displayImage,
    eggless,
    effectiveFlavour,
    effectiveBudget,
  ]);

  const variant = variants[variantIdx];
  const price = variant.price;
  const originalPrice = variant.originalPrice;
  const hasDiscount = Boolean(originalPrice && originalPrice > price);
  const isKgOffer = is1kgFreeOfferVariant(variant);
  const isStep2Variant =
    variant.weight.toLowerCase().includes("step 2") || (variant.offer || "").toLowerCase().includes("step 2");
  const isHasOffer = Boolean(variant.offer || isKgOffer || isStep2Variant);
  const displayOffer =
    variant.offer || (isStep2Variant ? "Step 2 Offer" : isKgOffer ? "1kg + 1/2kg Free" : undefined);
  const isOfferAvailableForEggless = Boolean(variant.isEggless);
  const isOfferActiveForCurrentPref = !eggless || isOfferAvailableForEggless;
  const itemOffer = isOfferActiveForCurrentPref ? displayOffer || product.badge || undefined : undefined;

  const currentEggPref = showEggPreference ? (eggless ? "eggless" : "egg") : "egg";

  const prepDetails = useMemo(() => {
    return getItemPreparationDetails({
      category: product.category,
      eggPreference: currentEggPref,
      isEggless: eggless,
      name: product.name,
      productId: product.id,
    });
  }, [product.category, currentEggPref, eggless, product.name, product.id]);

  const categoryHref =
    product.category === "dry-cakes"
      ? "/dry-cakes"
      : product.category === "snacks"
      ? "/snacks"
      : product.category === "bento-cake"
      ? "/bento-cake"
      : product.category === "wedding-cakes"
      ? "/wedding-cakes"
      : product.category === "first-birthday"
      ? "/first-birthday"
      : product.category === "custom-cake"
      ? "/custom-cake"
      : "/cakes";

  async function handleSubmitInquiry(e: React.FormEvent) {
    e.preventDefault();
    if (!inquiryName.trim() || inquiryName.trim().length < 2) {
      showToast("Please enter your name.", "error");
      return;
    }
    if (inquiryPhone.replace(/\D/g, "").length < 10) {
      showToast("Please enter a valid 10-digit mobile number.", "error");
      return;
    }
    if (!inquiryEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inquiryEmail.trim())) {
      showToast("Please enter a valid email address.", "error");
      return;
    }

    setSubmittingInquiry(true);
    try {
      const res = await fetch("/api/custom-cake-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customType: product.category === "wedding-cakes" ? "WEDDING" : "FIRST_BIRTHDAY",
          customerName: inquiryName.trim(),
          customerPhone: inquiryPhone.trim(),
          customerEmail: inquiryEmail.trim(),
          cakeName: product.name,
          flavorPreference: effectiveFlavour,
          isEggless: eggless,
          tierOrWeight: effectiveBudget,
          requestedDate: inquiryDate,
          description: inquiryNotes.trim(),
          referenceImageUrl: displayImage,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || "Could not send request. Please try again.", "error");
        return;
      }
      setInquirySuccessId(String(data.requestId));
      setModalMode("submitted");
      showToast("Your cake request has been sent to Lollipop Cake Shop!", "success");
    } catch {
      showToast("Network error. Please try again or use WhatsApp.", "error");
    } finally {
      setSubmittingInquiry(false);
    }
  }

  function handleAddToCart(e?: React.MouseEvent) {
    if (typeof window !== "undefined") {
      let x = window.innerWidth / 2;
      let y = window.innerHeight / 2;
      if (e?.currentTarget) {
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        x = rect.left + rect.width / 2;
        y = rect.top + rect.height / 2;
      }
      window.dispatchEvent(
        new CustomEvent("lollipop:fly-to-cart", {
          detail: {
            x,
            y,
            image: displayImage,
          },
        })
      );
    }

    addItem({
      id: `${product.id}${showEggPreference && eggless ? "-eggless" : ""}`,
      name: product.name,
      image: displayImage,
      weight: variant.weight,
      price,
      originalPrice,
      offer: itemOffer,
      quantity,
      eggPreference: currentEggPref,
      category: product.category,
      prepTime: prepDetails.prepTime,
    });
    showToast(`${product.name} added to bag`, "success");
  }

  function handleBuyNow() {
    addItem({
      id: `${product.id}${showEggPreference && eggless ? "-eggless" : ""}`,
      name: product.name,
      image: displayImage,
      weight: variant.weight,
      price,
      originalPrice,
      offer: itemOffer,
      quantity,
      eggPreference: currentEggPref,
      category: product.category,
      prepTime: prepDetails.prepTime,
    });
    router.push("/cart");
  }

  return (
    <div className="relative bg-[#FFF9F6] w-full flex-grow font-sans -mt-[76px] sm:-mt-[82px] pt-[76px] sm:pt-[82px]">
      <HeroBackgroundLayers subtle />
      <div className="relative z-10 max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="text-xs sm:text-sm mb-5 flex items-center gap-1.5">
          <Link
            href={categoryHref}
            className="text-[#A71349] underline underline-offset-4 hover:text-[#86103B] transition-colors font-medium"
          >
            {product.categoryName || "Cakes"}
          </Link>
          <span className="text-[#75534F]">/</span>
          <span className="text-[#7A4232] font-medium truncate">{product.name}</span>
        </nav>

        {/* Main 2-Column Product Showcase */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
          {/* Left: Product Image (click to reveal full photo) */}
          <div className="w-full">
            <button
              type="button"
              onClick={() => setIsImageModalOpen(true)}
              className="group relative aspect-square w-full rounded-[16px] overflow-hidden bg-[#F5EDE8] border border-[#EBC9C4]/60 cursor-zoom-in block focus:outline-none focus:ring-2 focus:ring-[#A71349]"
              aria-label={`View full photo of ${product.name}`}
            >
              <img
                src={displayImage}
                alt={product.name}
                width={1024}
                height={1024}
                className="w-full h-full object-cover object-[center_35%] group-hover:scale-[1.02] transition-transform duration-300"
                onError={(e) => {
                  const fallback = getDummyFallbackImage(product);
                  if ((e.target as HTMLImageElement).src !== fallback) {
                    (e.target as HTMLImageElement).src = fallback;
                  }
                }}
              />
              <span className="absolute bottom-3 right-3 bg-white/90 backdrop-blur-xs text-[#7A4232] border border-[#EBC9C4] rounded-full px-3 py-1.5 text-[11px] font-semibold flex items-center gap-1 shadow-sm opacity-90 group-hover:opacity-100 transition-opacity">
                <span className="material-symbols-outlined text-sm">zoom_in</span>
                <span>View Full Photo</span>
              </span>
            </button>
          </div>

          {/* Right: Purchase Panel */}
          <div className="flex flex-col">
            <h1 className="font-display font-semibold text-3xl sm:text-[38px] text-[#36130D] leading-tight mb-2">
              {product.name}
            </h1>

            <p className="text-[#4A251D] text-sm leading-relaxed mb-5">
              {product.description}
            </p>

            {/* Price + Soft Pink Pill (Standard orderable items only) */}
            {!isInquiryOnly && (
              <div className="flex flex-wrap items-center gap-3 mb-6">
                <span className="font-sans font-semibold text-2xl sm:text-[26px] text-[#36130D]">
                  ₹{price.toLocaleString("en-IN")}
                </span>
                {hasDiscount && (
                  <span className="text-base text-[#9C8B84] line-through">
                    ₹{originalPrice?.toLocaleString("en-IN")}
                  </span>
                )}
                <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-[#FFD6E6] text-[#A71349]">
                  for {variant.weight}
                </span>
                {!eggless && isHasOffer && (
                  <span className="bg-[#FFF0F5] text-[#A71349] border border-[#A71349]/30 text-xs font-semibold px-3 py-1 rounded-full">
                    {displayOffer} {!isOfferAvailableForEggless ? "(With Egg Only)" : ""}
                  </span>
                )}
              </div>
            )}

            {/* Choose Weight (Standard orderable items only) */}
            {!isInquiryOnly && (
              <div className="mb-5">
                <p className="text-xs font-bold text-[#36130D] mb-2">Choose weight</p>
                <div className="flex flex-wrap gap-2.5">
                  {variants.map((v, idx) => {
                    const isSelected = idx === variantIdx;
                    return (
                      <button
                        key={v.weight}
                        type="button"
                        onClick={() => setVariantIdx(idx)}
                        className={`px-4 py-2 rounded-[10px] text-xs sm:text-sm border transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                          isSelected
                            ? "bg-[#FFF0F5] border-[#A71349] text-[#A71349] font-semibold"
                            : "bg-white border-[#D6B8B3] text-[#36130D] hover:bg-[#FAE6E6] font-medium"
                        }`}
                      >
                        {isSelected && (
                          <span className="material-symbols-outlined text-sm leading-none">check</span>
                        )}
                        <span>{v.weight}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Cake Preference */}
            {showEggPreference && (
              <div className="mb-5">
                <p className="text-xs font-bold text-[#36130D] mb-2">Cake preference</p>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEggless(false)}
                    className={`px-4 py-2 rounded-[10px] text-xs sm:text-sm border transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                      !eggless
                        ? "bg-[#FFF0F5] border-[#A71349] text-[#A71349] font-semibold"
                        : "bg-white border-[#D6B8B3] text-[#36130D] hover:bg-[#FAE6E6] font-medium"
                    }`}
                  >
                    {!eggless && (
                      <span className="material-symbols-outlined text-sm leading-none">check</span>
                    )}
                    <span>With egg</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEggless(true)}
                    className={`px-4 py-2 rounded-[10px] text-xs sm:text-sm border transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                      eggless
                        ? "bg-[#FFF0F5] border-[#A71349] text-[#A71349] font-semibold"
                        : "bg-white border-[#D6B8B3] text-[#36130D] hover:bg-[#FAE6E6] font-medium"
                    }`}
                  >
                    {eggless && (
                      <span className="material-symbols-outlined text-sm leading-none">check</span>
                    )}
                    <span>Eggless</span>
                  </button>
                </div>
              </div>
            )}

            {isInquiryOnly ? (
              <>
                {/* Cake Flavour Varieties (Responsive Dropdown) */}
                <div className="mb-5">
                  <label
                    htmlFor="inquiry-flavour-select"
                    className="block text-xs font-bold text-[#36130D] mb-2"
                  >
                    Cake flavour varieties
                  </label>
                  <div className="relative w-full sm:max-w-md">
                    <select
                      id="inquiry-flavour-select"
                      value={selectedFlavour}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSelectedFlavour(val);
                        if (val !== "Other (Specify Flavour)") setCustomFlavour("");
                      }}
                      className="w-full appearance-none bg-white border border-[#D6B8B3] focus:border-[#A71349] focus:ring-2 focus:ring-[#A71349]/15 rounded-[10px] pl-3.5 pr-10 py-2.5 min-h-[44px] text-xs sm:text-sm font-semibold text-[#36130D] outline-none cursor-pointer transition-colors"
                    >
                      {INQUIRY_FLAVOURS.map((flavour) => (
                        <option key={flavour} value={flavour}>
                          {flavour}
                        </option>
                      ))}
                    </select>
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-lg text-[#A71349]">
                      expand_more
                    </span>
                  </div>
                  {selectedFlavour === "Other (Specify Flavour)" && (
                    <div className="mt-2.5 flex items-center w-full sm:max-w-md border border-[#D6B8B3] focus-within:border-[#A71349] focus-within:ring-2 focus-within:ring-[#A71349]/15 bg-white rounded-[10px] px-3.5 py-2.5 min-h-[44px] transition-colors">
                      <input
                        type="text"
                        value={customFlavour}
                        onChange={(e) => setCustomFlavour(e.target.value)}
                        placeholder="Type your preferred cake flavour..."
                        className="w-full bg-transparent text-xs sm:text-sm font-medium text-[#36130D] placeholder-[#6E504B] outline-none"
                      />
                    </div>
                  )}
                </div>

                {/* Budget Selection (Responsive Dropdown) */}
                <div className="mb-6">
                  <label
                    htmlFor="inquiry-budget-select"
                    className="block text-xs font-bold text-[#36130D] mb-2"
                  >
                    Your budget
                  </label>
                  <div className="relative w-full sm:max-w-md">
                    <select
                      id="inquiry-budget-select"
                      value={selectedBudget}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSelectedBudget(val);
                        if (val !== "Custom budget") setCustomBudget("");
                      }}
                      className="w-full appearance-none bg-white border border-[#D6B8B3] focus:border-[#A71349] focus:ring-2 focus:ring-[#A71349]/15 rounded-[10px] pl-3.5 pr-10 py-2.5 min-h-[44px] text-xs sm:text-sm font-semibold text-[#36130D] outline-none cursor-pointer transition-colors"
                    >
                      {BUDGET_PRESETS.map((preset) => (
                        <option key={preset} value={preset}>
                          {preset}
                        </option>
                      ))}
                    </select>
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-lg text-[#A71349]">
                      expand_more
                    </span>
                  </div>
                  {selectedBudget === "Custom budget" && (
                    <div className="mt-2.5 flex items-center gap-2 w-full sm:max-w-md border border-[#D6B8B3] focus-within:border-[#A71349] focus-within:ring-2 focus-within:ring-[#A71349]/15 bg-white rounded-[10px] px-3.5 py-2.5 min-h-[44px] transition-colors">
                      <span className="text-sm font-semibold text-[#A71349]">₹</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={customBudget}
                        onChange={(e) => setCustomBudget(e.target.value)}
                        placeholder="Enter your custom budget (e.g. 5500)"
                        className="w-full bg-transparent text-xs sm:text-sm font-medium text-[#36130D] placeholder-[#6E504B] outline-none"
                      />
                    </div>
                  )}
                </div>

                {/* Customer Details & Direct Request Submission */}
                <form onSubmit={handleSubmitInquiry} className="mb-4 space-y-3 bg-white border border-[#D6B8B3] rounded-[12px] p-4">
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-[#36130D]">
                      Send request directly to our bakery
                    </p>
                    <p className="text-[11px] text-[#4A251D] leading-relaxed">
                      Name, mobile number, and email are required. All updates (approval, updated budget quote, or cancellation) will be sent directly to your email.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required
                      value={inquiryName}
                      onChange={(e) => setInquiryName(e.target.value)}
                      placeholder="Your Name *"
                      className="w-full border border-[#D6B8B3] focus:border-[#A71349] rounded-[8px] px-3 py-2 text-xs sm:text-sm font-medium text-[#36130D] placeholder-[#6E504B] outline-none"
                    />
                    <input
                      type="tel"
                      required
                      value={inquiryPhone}
                      onChange={(e) => setInquiryPhone(e.target.value)}
                      placeholder="Mobile Number *"
                      className="w-full border border-[#D6B8B3] focus:border-[#A71349] rounded-[8px] px-3 py-2 text-xs sm:text-sm font-medium text-[#36130D] placeholder-[#6E504B] outline-none"
                    />
                    <input
                      type="email"
                      required
                      value={inquiryEmail}
                      onChange={(e) => setInquiryEmail(e.target.value)}
                      placeholder="Email *"
                      className="w-full border border-[#D6B8B3] focus:border-[#A71349] rounded-[8px] px-3 py-2 text-xs sm:text-sm font-medium text-[#36130D] placeholder-[#6E504B] outline-none"
                    />
                    <input
                      type="date"
                      value={inquiryDate}
                      onChange={(e) => setInquiryDate(e.target.value)}
                      className="w-full border border-[#D6B8B3] focus:border-[#A71349] rounded-[8px] px-3 py-2 text-xs sm:text-sm font-medium text-[#36130D] outline-none"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={inquiryNotes}
                    onChange={(e) => setInquiryNotes(e.target.value)}
                    placeholder="Weight / tiers / message on cake or any special notes (optional)"
                    className="w-full border border-[#D6B8B3] focus:border-[#A71349] rounded-[8px] px-3 py-2 text-xs sm:text-sm font-medium text-[#36130D] placeholder-[#6E504B] outline-none resize-none"
                  />

                  {inquirySuccessId ? (
                    <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-[8px] px-3.5 py-2.5 text-xs sm:text-sm font-medium">
                      Request <strong>#{inquirySuccessId}</strong> sent! Our bakery team has received your cake photo and details and will contact you shortly.
                    </div>
                  ) : (
                    <button
                      type="submit"
                      disabled={submittingInquiry}
                      className="w-full bg-[#A71349] hover:bg-[#86103B] disabled:opacity-60 text-white font-semibold text-sm px-6 py-3 rounded-[10px] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-lg">send</span>
                      <span>{submittingInquiry ? "Sending Request..." : "Send Cake Request"}</span>
                    </button>
                  )}
                </form>

                {/* Inquiry Action Buttons */}
                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    onClick={() => setModalMode("whatsapp")}
                    className="flex-1 bg-[#25D366] hover:bg-[#1EB956] text-white font-semibold text-sm px-6 py-3.5 rounded-[10px] transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-lg">chat</span>
                    <span>Inquire on WhatsApp</span>
                  </button>
                  <a
                    href={`tel:+${WHATSAPP_NUMBER}`}
                    className="sm:w-44 bg-white border border-[#A71349] text-[#A71349] hover:bg-[#FFF0F5] font-semibold text-sm px-6 py-3.5 rounded-[10px] transition-colors flex items-center justify-center gap-2"
                  >
                    <span className="material-symbols-outlined text-lg">call</span>
                    <span>Call Us</span>
                  </a>
                </div>
              </>
            ) : (
              <>
                {/* Preparation Time & Check Delivery */}
                <div className="mb-5">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm text-[#7A4232]">
                    <span className="material-symbols-outlined text-base text-[#A71349]">schedule</span>
                    <span>Preparation time: {prepDetails.prepTime}</span>
                    <span className="text-[#EBC9C4]">|</span>
                    <button
                      type="button"
                      onClick={() => setShowDeliveryInfo((prev) => !prev)}
                      className="text-[#A71349] underline underline-offset-4 hover:text-[#86103B] font-medium cursor-pointer"
                    >
                      Check delivery
                    </button>
                  </div>
                  {showDeliveryInfo && (
                    <p className="mt-2 text-xs text-[#75534F] bg-white border border-[#EBC9C4] rounded-[10px] px-3.5 py-2.5">
                      {prepDetails.description}
                    </p>
                  )}
                </div>

                {/* Quantity */}
                <div className="flex items-center gap-4 mb-6">
                  <span className="text-xs sm:text-sm font-semibold text-[#7A4232]">Quantity</span>
                  <div className="inline-flex items-center border border-[#EBC9C4] bg-white rounded-[10px] overflow-hidden h-10">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="w-10 h-10 flex items-center justify-center text-[#7A4232] hover:bg-[#FAE6E6] transition-colors cursor-pointer"
                      aria-label="Decrease quantity"
                    >
                      −
                    </button>
                    <span className="w-10 text-center text-sm font-semibold text-[#7A4232]">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                      className="w-10 h-10 flex items-center justify-center text-[#7A4232] hover:bg-[#FAE6E6] transition-colors cursor-pointer"
                      aria-label="Increase quantity"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    onClick={handleAddToCart}
                    className="flex-1 bg-[#A71349] hover:bg-[#86103B] text-white font-semibold text-sm px-6 py-3 rounded-[10px] transition-colors cursor-pointer"
                  >
                    Add to bag · ₹{(price * quantity).toLocaleString("en-IN")}
                  </button>
                  <button
                    type="button"
                    onClick={handleBuyNow}
                    className="sm:w-44 bg-white border border-[#A71349] text-[#A71349] hover:bg-[#FFF0F5] font-semibold text-sm px-6 py-3 rounded-[10px] transition-colors cursor-pointer"
                  >
                    Buy now
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* More cakes */}
        {similar.length > 0 && (
          <div className="mt-12 pt-8 border-t border-[#EBC9C4]">
            <h2 className="font-display font-bold text-xl sm:text-2xl text-[#7A4232] mb-5">
              More cakes
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
              {similar.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        )}
      </div>
      <CakeRequestModal
        mode={modalMode}
        requestId={inquirySuccessId}
        whatsappUrl={inquiryWhatsappUrl}
        onClose={() => setModalMode(null)}
      />

      {/* Full Photo Lightbox Modal */}
      {isImageModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsImageModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={product.name}
        >
          <button
            type="button"
            onClick={() => setIsImageModalOpen(false)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/95 hover:bg-white text-[#1C0D0A] font-bold text-lg flex items-center justify-center shadow-lg cursor-pointer"
            aria-label="Close full photo"
          >
            ✕
          </button>
          <div
            className="relative max-w-4xl max-h-[90vh] w-full flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={displayImage}
              alt={product.name}
              className="max-w-full max-h-[88vh] w-auto h-auto object-contain rounded-2xl shadow-2xl bg-white"
              onError={(e) => {
                const fallback = getDummyFallbackImage(product);
                if ((e.target as HTMLImageElement).src !== fallback) {
                  (e.target as HTMLImageElement).src = fallback;
                }
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
