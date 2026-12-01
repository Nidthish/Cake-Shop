"use client";

import { useMemo, useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import type { Product } from "@/types";
import CakeCardInteractive from "@/components/products/CakeCardInteractive";
import { HeroBackgroundLayers } from "@/components/home/HeroDecorations";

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
    <div className="relative bg-[#FFF9F6] w-full flex-grow -mt-[76px] sm:-mt-[82px] pt-[76px] sm:pt-[82px]">
      <HeroBackgroundLayers subtle />
      <main className="flex-grow w-full max-w-[1320px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 relative z-10 space-y-4 sm:space-y-6">
        {/* Top Title + Filters + Search Row */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 lg:gap-4">
          <div className="flex items-baseline gap-3 shrink-0">
            <h1 className="font-display text-3xl sm:text-[42px] font-bold text-[#36130D] tracking-tight leading-none">
              Shop cakes
            </h1>
            <span className="text-sm text-[#75534F] font-normal whitespace-nowrap">
              {filteredCakes.length} {filteredCakes.length === 1 ? "cake" : "cakes"}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 lg:flex-1 lg:justify-end">
            {/* Sort & Offer Filters (between Shop cakes and Search) */}
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <label className="flex items-center gap-1.5 border border-[#EBC9C4] rounded-[10px] px-3 py-2 text-xs sm:text-sm text-[#36130D] bg-transparent">
                <span className="text-[#75534F]">Sort:</span>
                <select
                  value={currentSort}
                  onChange={(e) => setCurrentSort(e.target.value)}
                  className="bg-transparent border-0 font-medium text-[#36130D] outline-none cursor-pointer pr-1"
                  suppressHydrationWarning
                >
                  <option value="default">Featured</option>
                  <option value="price-low">Price: low to high</option>
                  <option value="price-high">Price: high to low</option>
                  <option value="rating">Top rated</option>
                </select>
              </label>

              <select
                value={currentOffer}
                onChange={(e) => setCurrentOffer(e.target.value)}
                className={`border rounded-[10px] px-3 py-2 text-xs sm:text-sm outline-none cursor-pointer bg-transparent ${
                  currentOffer !== "all"
                    ? "border-[#A71349] text-[#A71349] font-semibold"
                    : "border-[#EBC9C4] text-[#36130D] hover:bg-[#FAE6E6]"
                }`}
                suppressHydrationWarning
                title="Filter cakes by offers"
              >
                <option value="all">All Offers</option>
                <option value="1kg-half-kg">1kg + 1/2kg Offer</option>
                <option value="step-2">Step 2 Offer</option>
              </select>

              {(currentSubCat !== "all" || currentOffer !== "all" || currentSearch || currentSort !== "default") && (
                <button
                  type="button"
                  onClick={resetAll}
                  className="border border-[#EBC9C4] rounded-[10px] px-3 py-2 text-xs sm:text-sm text-[#36130D] hover:bg-[#FAE6E6] transition-colors cursor-pointer"
                  suppressHydrationWarning
                >
                  Reset
                </button>
              )}
            </div>

            <label className="flex items-center gap-2.5 w-full sm:w-[280px] md:w-[320px] xl:w-[360px] border border-[#EBC9C4] focus-within:border-[#A71349] rounded-[12px] px-3.5 py-2.5 bg-transparent transition-colors shrink-0">
              <span className="material-symbols-outlined text-[#A71349] text-xl shrink-0">
                search
              </span>
              <input
                type="search"
                value={currentSearch}
                onChange={(e) => setCurrentSearch(e.target.value)}
                placeholder="Search cakes (e.g. Black Forest, Truffle…)"
                className="w-full min-w-0 bg-transparent border-0 text-sm text-[#36130D] placeholder-[#75534F] outline-none"
                suppressHydrationWarning
              />
            </label>
          </div>
        </div>

        {/* Full-Width Category Pills Row */}
        <div className="w-full">
          <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0 flex-nowrap sm:flex-wrap py-0.5 w-full">
            {categoryPills.map((pill) => {
              const isActive = currentSubCat === pill.subcat;
              return (
                <button
                  key={pill.subcat}
                  type="button"
                  onClick={() => setCurrentSubCat(pill.subcat)}
                  className={`shrink-0 px-4 py-2 rounded-[10px] border text-xs sm:text-sm transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? "bg-[#A71349] border-[#A71349] text-white font-semibold"
                      : "bg-transparent border-[#EBC9C4] text-[#36130D] hover:bg-[#FAE6E6] font-medium"
                  }`}
                  suppressHydrationWarning
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Products Grid */}
        {filteredCakes.length === 0 ? (
          <div className="col-span-full py-20 text-center">
            <span className="material-symbols-outlined text-6xl text-[#D8C3B3]">
              cake
            </span>
            <h3 className="font-display font-bold text-2xl text-[#5A2720] mt-4">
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
            className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4"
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
    </div>
  );
}
