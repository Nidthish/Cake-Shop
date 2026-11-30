"use client";

/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Product } from "@/types";
import { useCart } from "@/components/cart/CartProvider";
import { useToast } from "@/components/common/ToastProvider";
import ProductCard from "@/components/products/ProductCard";
import { HeroBackgroundLayers } from "@/components/home/HeroDecorations";
import { is1kgFreeOfferVariant, sortVariantsAscending } from "@/lib/products";
import { getDummyFallbackImage, getProductCardImage } from "@/lib/dummy-images";
import { getItemPreparationDetails } from "@/lib/preparation-time";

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
  const isBento = product.category === "bento-cake";
  const showEggPreference =
    isCakeCategory && (isBento ? product.egglessAvailable === true : product.egglessAvailable !== false);

  const [eggless, setEggless] = useState<boolean>(() => {
    if (!showEggPreference) return false;
    return product.isEggless !== undefined ? product.isEggless : false;
  });
  const [quantity, setQuantity] = useState(1);
  const [showDeliveryInfo, setShowDeliveryInfo] = useState(false);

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
          {/* Left: Product Image */}
          <div className="w-full">
            <div className="relative aspect-square w-full rounded-[16px] overflow-hidden bg-[#F5EDE8] border border-[#EBC9C4]/60">
              <img
                src={displayImage}
                alt={product.name}
                width={1024}
                height={1024}
                className="w-full h-full object-cover object-[center_35%]"
                onError={(e) => {
                  const fallback = getDummyFallbackImage(product);
                  if ((e.target as HTMLImageElement).src !== fallback) {
                    (e.target as HTMLImageElement).src = fallback;
                  }
                }}
              />
            </div>
          </div>

          {/* Right: Purchase Panel */}
          <div className="flex flex-col">
            <h1 className="font-display font-semibold text-3xl sm:text-[38px] text-[#7A4232] leading-tight mb-2">
              {product.name}
            </h1>

            <p className="text-[#75534F] text-sm leading-relaxed mb-5">
              {product.description}
            </p>

            {/* Price + Soft Pink Pill */}
            <div className="flex flex-wrap items-center gap-3 mb-6">
              <span className="font-sans font-semibold text-2xl sm:text-[26px] text-[#7A4232]">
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

            {/* Choose Weight */}
            <div className="mb-5">
              <p className="text-xs font-semibold text-[#7A4232] mb-2">Choose weight</p>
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
                          : "bg-white border-[#EBC9C4] text-[#7A4232] hover:bg-[#FAE6E6] font-medium"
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

            {/* Cake Preference */}
            {showEggPreference && (
              <div className="mb-5">
                <p className="text-xs font-semibold text-[#7A4232] mb-2">Cake preference</p>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEggless(false)}
                    className={`px-4 py-2 rounded-[10px] text-xs sm:text-sm border transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                      !eggless
                        ? "bg-[#FFF0F5] border-[#A71349] text-[#A71349] font-semibold"
                        : "bg-white border-[#EBC9C4] text-[#7A4232] hover:bg-[#FAE6E6] font-medium"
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
                        : "bg-white border-[#EBC9C4] text-[#7A4232] hover:bg-[#FAE6E6] font-medium"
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
    </div>
  );
}
