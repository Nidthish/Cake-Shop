"use client";

import Link from "next/link";
import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import type { Product, ProductVariant } from "@/types";
import { useCart } from "@/components/cart/CartProvider";

import { is1kgFreeOfferVariant, sortVariantsAscending } from "@/lib/products";
import { getProductCardImage, getDummyFallbackImage } from "@/lib/dummy-images";
import { getItemPreparationDetails } from "@/lib/preparation-time";

function getVariantIndexForOffer(variants: ProductVariant[], offerFilter?: string): number {
  if (!variants || variants.length === 0) return 0;

  if (offerFilter === "1kg-half-kg") {
    const idx = variants.findIndex((v) => {
      const off = (v.offer || "").toLowerCase();
      const wt = (v.weight || "").toLowerCase();
      return (
        off.includes("1/2") ||
        off.includes("half") ||
        (wt.includes("1kg") && off.includes("free") && !off.includes("step")) ||
        is1kgFreeOfferVariant(v)
      );
    });
    if (idx !== -1) return idx;
    const fallback1kg = variants.findIndex((v) => v.weight.toLowerCase() === "1kg" || v.weight.toLowerCase().includes("1kg"));
    if (fallback1kg !== -1) return fallback1kg;
  }

  if (offerFilter === "step-2") {
    const idx = variants.findIndex((v) => {
      const wt = (v.weight || "").toLowerCase();
      const off = (v.offer || "").toLowerCase();
      return wt.includes("step 2") || off.includes("step 2") || wt.includes("step-2");
    });
    if (idx !== -1) return idx;
  }

  if (offerFilter === "step-1") {
    const idx = variants.findIndex((v) => {
      const off = (v.offer || "").toLowerCase();
      return off.includes("step 1");
    });
    if (idx !== -1) return idx;
  }

  // Default: prefer 0.5kg variant
  const halfKgIdx = variants.findIndex(
    (v) =>
      v.weight.toLowerCase().includes("0.5") ||
      v.weight.toLowerCase().includes("500") ||
      (v.weight.toLowerCase().includes("1/2") && !v.weight.toLowerCase().includes("+")) ||
      v.weight.toLowerCase().includes("half")
  );
  return halfKgIdx !== -1 ? halfKgIdx : 0;
}

export default function CakeCardInteractive({
  product,
  animDelay = 0,
  activeOfferFilter = "all",
  resetToken = 0,
}: {
  product: Product;
  animDelay?: number;
  activeOfferFilter?: string;
  resetToken?: number;
}) {
  const router = useRouter();
  const { addItem } = useCart();
  const [eggPreference, setEggPreference] = useState<"egg" | "eggless">(
    product.isEggless !== undefined ? (product.isEggless ? "eggless" : "egg") : "egg"
  );
  const [isAdded, setIsAdded] = useState(false);

  const rawVariants =
    product.variants && product.variants.length > 0
      ? product.variants
      : [
          {
            weight: "0.5kg",
            price: product.minPrice || 370,
            originalPrice: product.originalPrice,
            offer: "",
          },
        ];

  // Stabilize variants array reference to prevent state reset on re-render
  const variants = useMemo(
    () => sortVariantsAscending(rawVariants),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(rawVariants.map((v) => `${v.weight}:${v.price}:${v.offer}`))]
  );

  const [selectedWeightIdx, setSelectedWeightIdx] = useState(() =>
    getVariantIndexForOffer(variants, activeOfferFilter)
  );

  // Sync selected variant when active offer filter changes or reset button is clicked
  useEffect(() => {
    if (activeOfferFilter && activeOfferFilter !== "all") {
      setSelectedWeightIdx(getVariantIndexForOffer(variants, activeOfferFilter));
    } else {
      setSelectedWeightIdx(getVariantIndexForOffer(variants, "all"));
    }
  }, [activeOfferFilter, resetToken]);

  const currentVariant = variants[selectedWeightIdx] || variants[0];
  const price = currentVariant.price;
  const rawOffer = currentVariant.offer || "";

  // The 1kg + 1/2kg free offer is active ONLY for egg cakes ("With Egg") unless variant is specifically eggless-enabled
  const isCakeCategory = ["cakes", "bento-cake", "wedding-cakes", "first-birthday", "custom-cake"].includes(product.category);
  const isBento = product.category === "bento-cake";
  const showEggPreference = isCakeCategory && (isBento ? product.egglessAvailable === true : product.egglessAvailable !== false);

  // Product-level offer flags (so card shows offer availability even if 0.5kg is currently selected)
  const productHasStep2 = variants.some((v) => v.weight.toLowerCase().includes("step 2") || (v.offer || "").toLowerCase().includes("step 2"));
  const productHasStep1 = variants.some((v) => (v.offer || "").toLowerCase().includes("step 1"));
  const productHasHalfKgOffer = isCakeCategory && variants.some((v) => is1kgFreeOfferVariant(v) || (v.offer || "").toLowerCase().includes("1/2"));
  const productHasAnyOffer = productHasHalfKgOffer || productHasStep2 || productHasStep1;

  // Selected variant offer flags
  const isStep2Variant = currentVariant.weight.toLowerCase().includes("step 2") || rawOffer.toLowerCase().includes("step 2");
  const isStep1Variant = rawOffer.toLowerCase().includes("step 1");
  const isHalfKgOfferVariant =
    !isStep1Variant &&
    !isStep2Variant &&
    (is1kgFreeOfferVariant(currentVariant) ||
      rawOffer.toLowerCase().includes("1/2") ||
      (currentVariant.weight.toLowerCase().includes("1kg") && rawOffer.toLowerCase().includes("free")));

  const isCurrentVariantOffer = isCakeCategory && (isHalfKgOfferVariant || isStep1Variant || isStep2Variant || Boolean(rawOffer));
  const isOfferActiveForPreference = eggPreference === "egg" || (eggPreference === "eggless" && Boolean(currentVariant.isEggless));
  const showSelectedOfferTag = isOfferActiveForPreference && isCurrentVariantOffer;

  const cardImage = getProductCardImage(product);

  function handleCardClick(e: React.MouseEvent) {
    const target = e.target as HTMLElement;
    if (target.closest("button") || target.closest("select") || target.closest("input")) {
      return;
    }
    router.push(`/products/${product.id}`);
  }

  function handleAddToCart(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();

    if (typeof window !== "undefined") {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      window.dispatchEvent(
        new CustomEvent("lollipop:fly-to-cart", {
          detail: {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
            image: cardImage,
          },
        })
      );
    }

    const actualEggPref = showEggPreference ? eggPreference : "egg";
    const prep = getItemPreparationDetails({
      category: product.category,
      eggPreference: actualEggPref,
      isEggless: actualEggPref === "eggless",
      name: product.name,
      productId: product.id,
    });

    addItem({
      id: `${product.id}${actualEggPref === "eggless" ? "-eggless" : ""}`,
      name: product.name,
      image: cardImage,
      weight: currentVariant.weight,
      price: price,
      originalPrice: currentVariant.originalPrice,
      offer: showSelectedOfferTag
        ? (isStep2Variant
            ? (rawOffer || "Step 2 Offer")
            : isStep1Variant
            ? (rawOffer || "Step 1: Get 1kg Free")
            : (rawOffer || "1kg + 1/2kg Free"))
        : undefined,
      quantity: 1,
      eggPreference: actualEggPref,
      category: product.category,
      prepTime: prep.prepTime,
    });

    setIsAdded(true);
    setTimeout(() => setIsAdded(false), 1200);
  }

  return (
    <div
      onClick={handleCardClick}
      className="product-card group relative bg-white border border-[#E8DBD2] rounded-[6px] p-2.5 sm:p-3 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 flex flex-col justify-between h-full font-sans cursor-pointer"
      style={{ animationDelay: `${animDelay}s` }}
      data-id={product.id}
    >
      <div className="relative aspect-square overflow-hidden bg-[#FAF5F0] rounded-[4px] border border-[#E6C184]/30 p-2 group-hover:border-[#962854]/40 transition-colors mb-2.5">
        <Link href={`/products/${product.id}`} className="block w-full h-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={cardImage}
            alt={product.name}
            loading="lazy"
            decoding="async"
            width={1024}
            height={1024}
            className="w-full h-full object-cover rounded-[3px] group-hover:scale-105 transition-transform duration-500"
            onError={(e) => {
              const fallback = getDummyFallbackImage(product);
              if ((e.target as HTMLImageElement).src !== fallback) {
                (e.target as HTMLImageElement).src = fallback;
              }
            }}
          />
        </Link>
      </div>

      <div className="pt-2 px-1 flex flex-col flex-grow">
        {/* SubCategory Tag & Offer Badge */}
        <div className="flex items-center justify-between mb-1.5 flex-wrap gap-1">
          <span className="text-[10px] font-bold text-[#962854] bg-[#FAF0F2] px-2 py-0.5 rounded-full font-sans">
            {product.subCategory || product.categoryName || "Special"}
          </span>
        </div>

        {/* Title */}
        <Link href={`/products/${product.id}`}>
          <h3 className="font-sans font-bold text-sm sm:text-base text-[#1C0D0A] mb-1 group-hover:text-[#962854] transition-colors leading-snug line-clamp-2 text-left">
            {product.name}
          </h3>
        </Link>

        {/* Product Description */}
        <p className="product-card-desc font-sans text-xs text-[#5C524E] line-clamp-2 mb-2.5 leading-relaxed font-normal text-left">
          {product.description}
        </p>

        {/* Weight Selector Label & Dynamic Side Info */}
        <div className="flex items-center justify-between mb-1.5 font-sans">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5C524E] text-left font-sans">
            Select Weight
          </p>
          <div className="card-side-info text-[9.5px] font-bold">
            {showSelectedOfferTag ? (
              <span className="text-[#962854] bg-[#FAF0F2] border border-[#962854]/30 px-2 py-0.5 rounded-full inline-flex items-center gap-0.5 font-sans">
                {isStep2Variant
                  ? (rawOffer || "Step 2 Special")
                  : isStep1Variant
                  ? (rawOffer || "1kg Free Offer")
                  : (rawOffer || "1/2kg Free Included!")}
              </span>
            ): eggPreference === "eggless" ? (
              <span className="text-[#962854] bg-[#FAF0F2] border border-[#962854]/30 px-2 py-0.5 rounded-md inline-flex items-center gap-0.5 font-sans">
                {isCurrentVariantOffer ? "Offer: With Egg Only" : "Order 1 Day Prior"}
              </span>
            ) : null}
          </div>
        </div>

        {/* Weight Selector Pills */}
        <div className="flex flex-wrap gap-1.5 mb-2.5 weight-selector font-sans">
          {variants.map((v, idx) => {
            const isThisOfferVar = is1kgFreeOfferVariant(v) || (v.offer && v.offer.toLowerCase().includes("1/2"));
            const isSelected = selectedWeightIdx === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setSelectedWeightIdx(idx);
                }}
                className={`weight-btn font-sans inline-flex items-center gap-1 cursor-pointer transition-all ${
                  isSelected ? "sel" : ""
                }`}
                data-price={v.price}
                data-orig={v.originalPrice}
                data-offer={v.offer || ""}
                suppressHydrationWarning
              >
                <span>{v.weight}</span>
              </button>
            );
          })}
        </div>

        {/* Price */}
        <div className="flex items-baseline gap-2 mb-2.5 font-sans text-left">
          <span className="price-display font-sans font-extrabold text-base sm:text-lg text-[#962854]">
            ₹{price}
          </span>
        </div>

        <div className="flex-grow" />

        {/* Egg Preference Section (Shown only if eggless is available for this cake) */}
        {showEggPreference && (
          <div className="mt-2 font-sans">
            <div className="flex gap-1.5 items-center">
              <button
                type="button"
                onClick={() => setEggPreference("egg")}
                className={`egg-toggle-btn font-sans ${
                  eggPreference === "egg" ? "sel-egg" : ""
                }`}
                suppressHydrationWarning
              >
                With Egg
              </button>
              <button
                type="button"
                onClick={() => setEggPreference("eggless")}
                className={`egg-toggle-btn font-sans ${
                  eggPreference === "eggless" ? "sel-eggless" : ""
                }`}
                suppressHydrationWarning
              >
                Eggless
              </button>
            </div>
          </div>
        )}

        {/* Card Footer: View Details & Add to Cart */}
        <div className="flex items-center justify-between mt-auto pt-2.5 border-t border-[#F1E6DF] font-sans">
          <Link
            href={`/products/${product.id}`}
            className="text-xs font-semibold text-[#5C524E] hover:text-[#962854] flex items-center gap-0.5 transition-colors group/link font-sans"
          >
            View Details{" "}
            <span className="material-symbols-outlined text-xs transition-transform group-hover/link:translate-x-0.5">
              arrow_forward
            </span>
          </Link>
          <button
            type="button"
            onClick={handleAddToCart}
            className={`add-to-cart-btn ${
              isAdded ? "bg-[#2A082C]" : "bg-[#962854] hover:bg-[#2A082C]"
            } text-white text-xs font-semibold px-3.5 py-1.5 rounded-lg transition-all duration-200 flex items-center justify-center gap-1 shadow-xs hover:shadow-sm hover:scale-105 active:scale-95 font-sans`}
            suppressHydrationWarning
          >
            {isAdded ? (
              <>
                <span className="material-symbols-outlined text-xs">check</span>{" "}
                Added
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-xs">
                  shopping_bag
                </span>{" "}
                Add
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
