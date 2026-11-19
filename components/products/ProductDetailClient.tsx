"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Product } from "@/types";
import { useCart } from "@/components/cart/CartProvider";
import { useToast } from "@/components/common/ToastProvider";
import ProductCard from "@/components/products/ProductCard";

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
    : [{ weight: "Regular", price: product.price ?? product.minPrice ?? 0 }];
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
  const isCakeCategory = ["cakes", "bento-cake", "wedding-cakes", "first-birthday", "custom-cake"].includes(product.category);
  const isBento = product.category === "bento-cake";
  // Bento cakes are always egg by default; show egg preference only if egglessAvailable is explicitly true.
  // Other cakes show egg preference unless egglessAvailable is explicitly set to false.
  const showEggPreference = isCakeCategory && (isBento ? product.egglessAvailable === true : product.egglessAvailable !== false);

  // Default to product.isEggless preference if set for cakes, otherwise default to with egg (false)
  const [eggless, setEggless] = useState<boolean>(() => {
    if (!showEggPreference) return false;
    return product.isEggless !== undefined ? product.isEggless : false;
  });
  const [cakeMessage, setCakeMessage] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [tab, setTab] = useState<"description" | "ingredients">("description");

  const variant = variants[variantIdx];
  const price = variant.price;
  const originalPrice = variant.originalPrice;
  const hasDiscount = Boolean(originalPrice && originalPrice > price);
  const isKgOffer = is1kgFreeOfferVariant(variant);
  const isStep2Variant = variant.weight.toLowerCase().includes("step 2") || (variant.offer || "").toLowerCase().includes("step 2");
  const isHasOffer = Boolean(variant.offer || isKgOffer || isStep2Variant);
  const displayOffer = variant.offer || (isStep2Variant ? "Step 2 Offer" : (isKgOffer ? "1kg + 1/2kg Free" : undefined));
  const isOfferAvailableForEggless = Boolean(variant.isEggless);
  const isOfferActiveForCurrentPref = !eggless || isOfferAvailableForEggless;
  const itemOffer = isOfferActiveForCurrentPref
    ? (displayOffer || product.badge || undefined)
    : undefined;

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

  const rating = useMemo(() => Math.round(product.rating * 10) / 10, [product.rating]);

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
      cakeMessage: isCakeCategory ? (cakeMessage.trim() || undefined) : undefined,
      quantity,
      eggPreference: currentEggPref,
      category: product.category,
      prepTime: prepDetails.prepTime,
    });
    showToast(`${product.name} added to cart`, "success");
  }

  function handleBuyNow() {
    // Instant Buy Now: Add directly to cart with NO fly-to-cart animation
    addItem({
      id: `${product.id}${showEggPreference && eggless ? "-eggless" : ""}`,
      name: product.name,
      image: displayImage,
      weight: variant.weight,
      price,
      originalPrice,
      offer: itemOffer,
      cakeMessage: isCakeCategory ? (cakeMessage.trim() || undefined) : undefined,
      quantity,
      eggPreference: currentEggPref,
      category: product.category,
      prepTime: prepDetails.prepTime,
    });
    router.push("/cart");
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-14">
        {/* Gallery / Image Column - Sticky on desktop so it stays in view alongside product details & description */}
        <div className="w-full">
          <div className="lg:sticky lg:top-10 transition-all">
            <div className="bg-white border-2 border-[#D8C7B8] p-2.5 sm:p-3 shadow-[0_4px_24px_-4px_rgba(28,13,10,0.06)] relative group">
              <div className="relative aspect-square overflow-hidden bg-[#FAF5F0] border border-[#E5DACF]">
                <img
                  src={displayImage}
                  alt={product.name}
                  width={1024}
                  height={1024}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  onError={(e) => {
                    const fallback = getDummyFallbackImage(product);
                    if ((e.target as HTMLImageElement).src !== fallback) {
                      (e.target as HTMLImageElement).src = fallback;
                    }
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Purchase panel */}
        <div className="flex flex-col">
          {product.badge && (
            <span className="self-start bg-[#962854] text-white text-[10px] font-bold uppercase tracking-wide px-3 py-1 rounded-full mb-3">
              {product.badge}
            </span>
          )}
          <h1 className="font-display font-bold text-3xl sm:text-4xl text-[#1C0D0A] leading-tight mb-2">
            {product.name}
          </h1>

          <p className="text-[#5C524E] text-sm leading-relaxed mb-6">{product.description}</p>

          <div className="flex flex-wrap items-center gap-3 mb-6">
            <span className="font-display font-bold text-3xl text-[#1C0D0A]">₹{price}</span>
            {hasDiscount && <span className="text-base text-[#9C8B84] line-through">₹{originalPrice}</span>}
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-[#FAF3EC] text-[#962854] border border-[#E6C184]/60">
              {variant.weight}
            </span>
            {!eggless && isHasOffer && (
              <span className="bg-[#FAF0F2] text-[#962854] border border-[#962854]/30 text-xs font-bold px-3.5 py-1.5 rounded-full shadow-xs">
                {displayOffer} {!isOfferAvailableForEggless ? "(With Egg Only)" : ""}
              </span>
            )}
            {eggless && isHasOffer && (
              isOfferAvailableForEggless ? (
                <span className="bg-[#FAF0F2] text-[#962854] border border-[#962854]/30 text-xs font-bold px-3.5 py-1.5 rounded-full shadow-xs">
                  {displayOffer} (Eggless Offer)
                </span>
              ) : (
                <span className="bg-[#FAF3EC] text-[#962854] border border-[#962854]/30 text-xs font-semibold px-3.5 py-1.5 rounded-full shadow-2xs">
                  Special Offers for this size are valid for With Egg only
                </span>
              )
            )}
          </div>

          {/* Weight / variant selector or single weight quantity display */}
          {variants.length > 1 ? (
            <div className="mb-5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#5C524E] mb-2">Select Weight</p>
              <div className="flex flex-wrap gap-2">
                {variants.map((v, idx) => {
                  const hasVOffer = (!eggless || Boolean(v.isEggless)) && (v.offer || is1kgFreeOfferVariant(v));
                  return (
                    <button
                      key={v.weight}
                      onClick={() => setVariantIdx(idx)}
                      className={`thumb-btn px-4 py-2 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1.5 ${
                        idx === variantIdx
                          ? "bg-[#1C0D0A] text-white border-[#1C0D0A]"
                          : "bg-white text-[#5C524E] border-[#E6C184]/40 hover:border-[#962854]"
                      }`}
                    >
                      <span>{v.weight}</span>
                      {hasVOffer && (
                        <span className="text-[10px] bg-[#962854] text-white px-1.5 py-0.5 rounded-md font-bold">
                          {v.offer ? (v.offer.length > 14 ? "OFFER" : v.offer) : "FREE 1/2kg"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mb-5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#5C524E] mb-2">Weight</p>
              <div className="flex flex-wrap gap-2">
                <span className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#1C0D0A] text-white border border-[#1C0D0A] inline-block shadow-xs">
                  {variant.weight}
                </span>
              </div>
            </div>
          )}

          {/* Egg Preference Dropdown (Available only for genuine celebration cakes) */}
          {showEggPreference && (
            <div className="mb-5 max-w-xs">
              <label htmlFor="egg-preference-select" className="block text-xs font-bold uppercase tracking-wider text-[#5C524E] mb-2">
                Cake Preference
              </label>
              <div className="relative">
                <select
                  id="egg-preference-select"
                  value={eggless ? "eggless" : "egg"}
                  onChange={(e) => setEggless(e.target.value === "eggless")}
                  className="w-full appearance-none bg-white border-2 border-[#E6C184]/50 hover:border-[#962854] text-[#1C0D0A] font-bold text-sm px-4 py-3 pr-10 rounded-2xl shadow-sm focus:outline-none focus:border-[#962854] focus:ring-4 focus:ring-[#962854]/15 transition-all cursor-pointer"
                >
                  <option value="egg">With Egg</option>
                  <option value="eggless">Eggless</option>
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3.5 text-[#962854]">
                  <span className="material-symbols-outlined text-xl">expand_more</span>
                </div>
              </div>
            </div>
          )}

          {/* Preparation Time Lead Time Section (Dynamic based on product category & egg preference) */}
          <div className="mb-6 p-4 rounded-2xl border transition-all duration-300 bg-gradient-to-br from-[#FFFDF9] via-[#FAF5EE] to-[#FFF9F5] border-[#E6C184]/50 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-sm ${
                    prepDetails.is24Hour
                      ? "bg-[#962854]/10 text-[#962854]"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  <span className="material-symbols-outlined text-base">
                    {prepDetails.is24Hour ? "schedule" : "timer"}
                  </span>
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#5C524E]">
                  Preparation Time
                </span>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs ${
                  prepDetails.is24Hour
                    ? "bg-[#962854] text-white"
                    : "bg-emerald-700 text-white"
                }`}
              >
                <span>{prepDetails.prepTime}</span>
                {prepDetails.is24Hour && (
                  <span className="text-[10px] font-normal opacity-90">• 24 Hours Lead</span>
                )}
              </span>
            </div>

            <p className="text-xs text-[#2A082C] font-medium leading-relaxed">
              {prepDetails.description}
            </p>

            {prepDetails.is24Hour && (
              <div className="mt-2.5 pt-2.5 border-t border-[#E6C184]/30 flex items-start gap-1.5 text-[11px] text-[#802B52]">
                <span className="material-symbols-outlined text-sm shrink-0 mt-0.5">info</span>
                <span>
                  Delivery slots for this item become available strictly after 24 hours from your order time.
                </span>
              </div>
            )}
          </div>

          {/* Quantity */}
          <div className="mb-6">
            <p className="text-xs font-bold uppercase tracking-wider text-[#5C524E] mb-2">Quantity</p>
            <div className="inline-flex items-center border border-[#E6C184]/40 rounded-xl overflow-hidden">
              <button
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-10 h-10 flex items-center justify-center text-[#1C0D0A] hover:bg-[#FAF3EC]"
                aria-label="Decrease quantity"
              >
                −
              </button>
              <span className="w-10 text-center text-sm font-bold">{quantity}</span>
              <button
                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                className="w-10 h-10 flex items-center justify-center text-[#1C0D0A] hover:bg-[#FAF3EC]"
                aria-label="Increase quantity"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 mb-8">
            <button onClick={handleAddToCart} className="add-to-cart-btn btn-secondary flex-1 py-3.5 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2">
              <span className="material-symbols-outlined text-base">shopping_bag</span> Add to Cart
            </button>
            <button onClick={handleBuyNow} className="btn-primary flex-1 py-3.5 text-xs font-bold uppercase tracking-wider">
              Buy Now
            </button>
          </div>

          {/* Tabs */}
          <div className="border-t border-[#E6C184]/30 pt-5">
            <div className="flex gap-6 mb-4">
              <button
                onClick={() => setTab("description")}
                className={`detail-tab-btn text-xs font-bold uppercase tracking-wider pb-2 border-b-2 transition-colors ${
                  tab === "description" ? "border-[#962854] text-[#1C0D0A]" : "border-transparent text-[#9C8B84]"
                }`}
              >
                Description
              </button>
              {product.ingredients && product.ingredients.length > 0 && (
                <button
                  onClick={() => setTab("ingredients")}
                  className={`detail-tab-btn text-xs font-bold uppercase tracking-wider pb-2 border-b-2 transition-colors ${
                    tab === "ingredients" ? "border-[#962854] text-[#1C0D0A]" : "border-transparent text-[#9C8B84]"
                  }`}
                >
                  Ingredients
                </button>
              )}
            </div>
            <div className="detail-tab-content text-sm text-[#5C524E] leading-relaxed">
              {tab === "description" ? (
                <div className="space-y-3">
                  <p>{product.description}</p>
                  <div className="mt-3 pt-3 border-t border-[#E6C184]/30 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-[#1C0D0A]">Preparation Time:</span>
                    <span className={`inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded-md ${
                      prepDetails.is24Hour
                        ? "bg-[#962854]/10 text-[#962854]"
                        : "bg-emerald-50 text-emerald-800"
                    }`}>
                      <span className="material-symbols-outlined text-sm">schedule</span>
                      {prepDetails.prepTime} ({prepDetails.badgeLabel})
                    </span>
                  </div>
                </div>
              ) : (
                <ul className="list-disc pl-5 space-y-1">
                  {product.ingredients?.map((ing) => (
                    <li key={ing}>{ing}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Similar products */}
      {similar.length > 0 && (
        <div className="mt-16 pt-10 border-t border-[#E6C184]/30">
          <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#1C0D0A] mb-6">You May Also Like</h2>
          <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
            {similar.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
