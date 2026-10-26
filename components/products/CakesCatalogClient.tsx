"use client";

import { useMemo, useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import type { Product } from "@/types";
import CakeCardInteractive from "@/components/products/CakeCardInteractive";

function normalizeOfferFilter(raw?: string | null): string {
  if (!raw) return "all";
  const val = raw.toLowerCase().trim();
  if (
    val === "1kg-half-kg" ||
    val === "1kg" ||
    val === "1kg+1/2kg" ||
    val === "1kg-free" ||
    val === "1/2kg" ||
    val.includes("1kg") ||
    val.includes("half") ||
    val.includes("1/2")
  ) {
    return "1kg-half-kg";
  }
  if (val === "step-2" || val.includes("step-2") || val.includes("step 2")) {
    return "step-2";
  }
  if (val === "step-1" || val.includes("step-1") || val.includes("step 1")) {
    return "step-1";
  }
  return "all";
}

export default function CakesCatalogClient({
  allCakes,
  initialOffer = "all",
  initialSubCat = "all",
  initialSearch = "",
}: {
  allCakes: Product[];
  initialOffer?: string;
  initialSubCat?: string;
  initialSearch?: string;
}) {
  const searchParams = useSearchParams();
  const [currentSubCat, setCurrentSubCat] = useState(initialSubCat || "all");
  const [currentOffer, setCurrentOffer] = useState(() => normalizeOfferFilter(initialOffer));
  const [currentSearch, setCurrentSearch] = useState(initialSearch || "");
  const [currentSort, setCurrentSort] = useState("default");
  const [resetToken, setResetToken] = useState(0);

  // Sync state if URL query params change (e.g. from popup click or navigation)
  useEffect(() => {
    const paramOffer = searchParams?.get("offer");
    if (paramOffer) {
      setCurrentOffer(normalizeOfferFilter(paramOffer));
    }
    const paramSubCat = searchParams?.get("subcat");
    if (paramSubCat) {
      setCurrentSubCat(paramSubCat);
    }
  }, [searchParams]);

  useEffect(() => {
    if (initialOffer && initialOffer !== "all") {
      setCurrentOffer(normalizeOfferFilter(initialOffer));
    }
  }, [initialOffer]);

  const categoryPills = useMemo(() => {
    const defaultSubs = [
      "Normal Flavors",
      "Choco Cakes",
      "Choco Special",
      "Delight Cakes",
      "Rich Special",
      "Premium Cakes",
      "Fruit Cakes",
      "Extreme Combo",
    ];

    const extraSubs = new Set<string>();
    allCakes.forEach((c) => {
      const sub = c.subCategory || c.categoryName;
      if (sub && sub !== "General" && sub !== "cakes" && !defaultSubs.includes(sub)) {
        extraSubs.add(sub);
      }
    });

    const combined = [...defaultSubs, ...Array.from(extraSubs)];
    return [
      { label: "All Cakes", subcat: "all" },
      ...combined.map((s) => ({ label: s, subcat: s })),
    ];
  }, [allCakes]);

  function resetAll() {
    setCurrentSubCat("all");
    setCurrentOffer("all");
    setCurrentSearch("");
    setCurrentSort("default");
    setResetToken((prev) => prev + 1);
    if (typeof window !== "undefined" && window.location.search) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }

  const filteredCakes = useMemo(() => {
    let list = [...allCakes];

    // 1. Subcategory filter
    if (currentSubCat !== "all") {
      const query = currentSubCat.toLowerCase().trim();
      const queryClean = query.replace(/[^a-z0-9]/g, "");
      list = list.filter((p) => {
        const pSub = (p.subCategory || "").toLowerCase().trim();
        const pSubClean = pSub.replace(/[^a-z0-9]/g, "");
        const pCatName = (p.categoryName || "").toLowerCase().trim();
        const pCatClean = pCatName.replace(/[^a-z0-9]/g, "");
        return (
          pSub === query ||
          pSubClean === queryClean ||
          pCatClean === queryClean ||
          pSub.includes(query) ||
          query.includes(pSub)
        );
      });
    }

    // 2. Offer-based filter
    if (currentOffer !== "all") {
      if (currentOffer === "1kg-half-kg") {
        list = list.filter((p) => {
          // 1. Direct variant offer or 1kg offer helper
          const hasVariantOffer = p.variants?.some((v) => {
            const off = (v.offer || "").toLowerCase();
            const wt = (v.weight || "").toLowerCase();
            return (
              off.includes("1/2") ||
              off.includes("half") ||
              (wt.includes("1kg") && off.includes("free") && !off.includes("step")) ||
              (wt.includes("1kg") && !wt.includes("1.5") && (v.price === 699 || v.price === 750 || v.price === 799 || v.price === 850 || v.price === 1200))
            );
          });
          if (hasVariantOffer) return true;

          // 2. Category fallback check (Normal Flavors, Choco Cakes, Choco Special, Extreme Combo with 1kg variant)
          const sub = (p.subCategory || p.categoryName || "").toLowerCase();
          const isEligibleCat =
            sub.includes("normal") ||
            sub.includes("choco") ||
            sub.includes("extreme") ||
            sub.includes("forest");
          const has1kgVariant = p.variants?.some((v) => {
            const wt = (v.weight || "").toLowerCase();
            return wt === "1kg" || (wt.includes("1kg") && !wt.includes("1.5"));
          });
          return Boolean(isEligibleCat && has1kgVariant);
        });
      } else if (currentOffer === "step-2") {
        list = list.filter((p) => {
          const sub = (p.subCategory || p.categoryName || "").toLowerCase();
          const hasStep2Variant = p.variants && p.variants.some((v) => {
            const wt = (v.weight || "").toLowerCase();
            const off = (v.offer || "").toLowerCase();
            return wt.includes("step 2") || off.includes("step 2") || wt.includes("step-2");
          });
          return Boolean(hasStep2Variant || sub.includes("delight"));
        });
      } else if (currentOffer === "step-1") {
        list = list.filter((p) => {
          const sub = (p.subCategory || p.categoryName || "").toLowerCase();
          const hasStep1Variant = p.variants && p.variants.some((v) => {
            const off = (v.offer || "").toLowerCase();
            return off.includes("step 1");
          });
          return Boolean(hasStep1Variant || sub.includes("delight"));
        });
      }
    }

    // 3. Search query filter
    if (currentSearch.trim()) {
      const q = currentSearch.toLowerCase().trim();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.subCategory && p.subCategory.toLowerCase().includes(q)) ||
          (p.description && p.description.toLowerCase().includes(q)) ||
          (p.variants &&
            p.variants.some(
              (v) =>
                v.weight.toLowerCase().includes(q) ||
                (v.offer && v.offer.toLowerCase().includes(q))
            ))
      );
    }

    // 4. Sort
    if (currentSort === "price-low") {
      list.sort(
        (a, b) =>
          (a.minPrice || a.variants?.[0]?.price || 0) -
          (b.minPrice || b.variants?.[0]?.price || 0)
      );
    } else if (currentSort === "price-high") {
      list.sort(
        (a, b) =>
          (b.minPrice || b.variants?.[0]?.price || 0) -
          (a.minPrice || a.variants?.[0]?.price || 0)
      );
    } else if (currentSort === "rating") {
      list.sort((a, b) => b.rating - a.rating);
    }

    return list;
  }, [allCakes, currentSubCat, currentOffer, currentSearch, currentSort]);

  return (
    <>
      {/* ── HERO BANNER ────────────────────────────────────────────────────── */}
      <section className="bg-gradient-to-r from-[#FFF9F5] via-[#FAF3EC] to-[#FAF0F2] py-10 sm:py-14 border-b border-[#E6C184]/20 text-center relative z-10 overflow-hidden">
        {/* Subtle decorative background glow */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute -top-10 -left-10 w-44 h-44 bg-[#E6C184]/15 rounded-full blur-3xl animate-pulse" />
          <div className="absolute -bottom-10 -right-10 w-48 h-48 bg-[#962854]/10 rounded-full blur-3xl animate-pulse" />
        </div>

        <div className="max-w-4xl mx-auto px-4 sm:px-6 relative z-10">
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold text-[#1C0D0A] mt-1 leading-tight tracking-tight">
            Signature Cake Collection
          </h1>
          <p className="text-base sm:text-lg text-[#4A3E39] mt-3 max-w-2xl mx-auto leading-relaxed font-normal">
            Every cake is handcrafted fresh to order. Choose your weight, pick
            your preference, and we&apos;ll bake it fresh for you.
          </p>
        </div>
      </section>

      {/* ── FILTER BAR ──────────────────────────────────────────────── */}
      <section className="bg-white/95 backdrop-blur-md border-b border-[#F1E6DF] shadow-sm relative z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 space-y-3">
          {/* Search + Sort row */}
          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
            <div className="relative flex-grow w-full sm:max-w-md">
              <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[#962854] text-lg pointer-events-none">
                search
              </span>
              <input
                type="text"
                value={currentSearch}
                onChange={(e) => setCurrentSearch(e.target.value)}
                placeholder="Search Black Forest, Truffle, 0.5kg…"
                className="w-full h-10 bg-[#FFF9F5] border border-[#D8C3B3] focus:border-[#962854] focus:ring-2 focus:ring-[#962854]/20 rounded-lg pl-10 pr-4 text-xs sm:text-sm font-semibold text-[#1C0D0A] outline-none transition-all placeholder-[#A89890]"
                suppressHydrationWarning
              />
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              {/* Offers filter dropdown */}
              <div className="relative flex-1 min-w-0 sm:flex-none sm:w-44">
                <select
                  value={currentOffer}
                  onChange={(e) => setCurrentOffer(e.target.value)}
                  className={`w-full h-10 bg-[#FFF9F5] border rounded-lg pl-3 pr-7 text-xs font-bold outline-none cursor-pointer transition-all appearance-none truncate ${
                    currentOffer !== "all"
                      ? "border-[#962854] text-[#962854] ring-2 ring-[#962854]/20 bg-[#FAF0F2]"
                      : "border-[#D8C3B3] text-[#1C0D0A] hover:border-[#962854] focus:border-[#962854]"
                  }`}
                  suppressHydrationWarning
                  title="Filter cakes by offers"
                >
                  <option value="all">All Offers</option>
                  <option value="1kg-half-kg">1kg + 1/2kg Offer</option>
                  <option value="step-2">Step 2 Offer</option>
                </select>
                <span className="material-symbols-outlined pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-sm text-[#962854]">
                  expand_more
                </span>
              </div>

              {/* Sort dropdown */}
              <div className="relative flex-1 min-w-0 sm:flex-none sm:w-36">
                <select
                  value={currentSort}
                  onChange={(e) => setCurrentSort(e.target.value)}
                  className="w-full h-10 bg-[#FFF9F5] border border-[#D8C3B3] hover:border-[#962854] focus:border-[#962854] rounded-lg pl-3 pr-7 text-xs font-bold text-[#1C0D0A] outline-none cursor-pointer appearance-none transition-all truncate"
                  suppressHydrationWarning
                >
                  <option value="default">Featured</option>
                  <option value="price-low">Price: Low to High</option>
                  <option value="price-high">Price: High to Low</option>
                  <option value="rating">Top Rated</option>
                </select>
                <span className="material-symbols-outlined pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-sm text-[#5C524E]">
                  expand_more
                </span>
              </div>

              {/* Reset button - Never cut off */}
              <button
                type="button"
                onClick={resetAll}
                className="h-10 flex items-center justify-center gap-1 px-3 sm:px-3.5 text-xs font-bold uppercase tracking-wider bg-[#962854] text-white hover:bg-[#2A082C] active:scale-95 shadow-xs rounded-lg transition-all whitespace-nowrap shrink-0"
                suppressHydrationWarning
                title="Reset all filters"
              >
                <span className="material-symbols-outlined text-sm leading-none">restart_alt</span>
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Category Filter Card Pills (Mobile & Desktop Responsive) */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar scrollbar-none py-1 -mx-4 px-4 sm:mx-0 sm:px-0 flex-nowrap sm:flex-wrap">
            {categoryPills.map((pill) => {
              const isActive = currentSubCat === pill.subcat;
              return (
                <button
                  key={pill.subcat}
                  type="button"
                  onClick={() => setCurrentSubCat(pill.subcat)}
                  className={`cat-pill shrink-0 h-9 px-3.5 flex items-center justify-center rounded-lg border transition-all whitespace-nowrap text-xs font-bold cursor-pointer active:scale-95 ${
                    isActive
                      ? "bg-[#962854] text-white border-[#962854] shadow-xs"
                      : "bg-[#FFF9F5] text-[#1C0D0A] border-[#D8C3B3] hover:border-[#962854] hover:bg-[#FAF0F2]"
                  }`}
                  suppressHydrationWarning
                >
                  {pill.label}{" "}
                  {pill.subcat === "all" && (
                    <span className="opacity-80 ml-1">({allCakes.length})</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── PRODUCTS SECTION ───────────────────────────────────────────────── */}
      <main className="flex-grow max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 relative z-10 w-full">
        {/* Results bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-8 pb-4 border-b border-[#E6C184]/20">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-black uppercase tracking-wider text-[#1C0D0A]">
                Showing {filteredCakes.length} Unique Cake
                {filteredCakes.length !== 1 ? "s" : ""}
              </span>
              {currentOffer !== "all" && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#FAF0F2] text-[#962854] border border-[#962854]/30 px-2.5 py-0.5 rounded-full shadow-2xs">
                  <span className="material-symbols-outlined text-xs">local_offer</span>
                  {currentOffer === "1kg-half-kg"
                    ? "1kg + 1/2kg Offer"
                    : currentOffer === "step-2"
                    ? "Step 2 Offer"
                    : currentOffer === "step-1"
                    ? "Step 1: Get 1kg Free"
                    : currentOffer}
                </span>
              )}
            </div>
            <p className="text-xs text-[#5C524E] mt-0.5">
              Each cake is handcrafted fresh to order
            </p>
          </div>
        </div>

        {/* Products Grid */}
        {filteredCakes.length === 0 ? (
          <div className="col-span-full py-20 text-center">
            <span className="material-symbols-outlined text-6xl text-[#D8C3B3]">
              cake
            </span>
            <h3 className="font-display font-bold text-2xl text-[#1C0D0A] mt-4">
              No cakes found
            </h3>
            <p className="text-sm text-[#4A3E39] mt-2">
              Try adjusting your search, category, or offer filter.
            </p>
            <button
              type="button"
              onClick={resetAll}
              className="mt-5 btn-primary text-xs uppercase tracking-wider py-3 px-8 rounded-xl"
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <div
            id="cakes-grid"
            className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6 min-h-[400px]"
          >
            {filteredCakes.map((p, idx) => (
              <CakeCardInteractive
                key={p.id}
                product={p}
                animDelay={(idx % 8) * 0.04}
                activeOfferFilter={currentOffer}
                resetToken={resetToken}
              />
            ))}
          </div>
        )}
      </main>
    </>
  );
}
