"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { Product } from "@/types";
import ProductCard from "@/components/products/ProductCard";
import { HeroBackgroundLayers } from "@/components/home/HeroDecorations";
import { isInquiryOnlyCategory } from "@/lib/products";

export interface Pill {
  label: string;
  keyword: string; // matched against category/subCategory/name/description (lowercased)
}

export default function CategoryPageClient({
  products,
  pills,
  allLabel = "All Items",
  searchPlaceholder = "Search this collection...",
}: {
  products: Product[];
  pills?: Pill[];
  allLabel?: string;
  searchPlaceholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [activePill, setActivePill] = useState<string>("all");
  const [sort, setSort] = useState<"default" | "price-asc" | "price-desc">("default");

  const isInquiryOnly =
    products.length > 0 && products.every((p) => isInquiryOnlyCategory(p.category));

  // Dynamically compute all subcategory pills:
  // Predefined pills + any distinct subcategories present on products
  const allPills = useMemo(() => {
    const list: Pill[] = pills ? [...pills] : [];

    for (const p of products) {
      const sub = (p.subCategory || "").trim();
      if (
        !sub ||
        sub.toLowerCase() === "general" ||
        sub.toLowerCase() === (p.category || "").toLowerCase()
      ) {
        continue;
      }

      const subLower = sub.toLowerCase();
      const alreadyCovered = list.some((pill) => {
        const pillKw = pill.keyword.toLowerCase();
        const pillLbl = pill.label.toLowerCase();
        return (
          pillKw === subLower ||
          pillLbl === subLower ||
          subLower.includes(pillKw) ||
          pillLbl.includes(subLower)
        );
      });

      if (!alreadyCovered) {
        list.push({
          label: sub,
          keyword: subLower,
        });
      }
    }
    return list;
  }, [pills, products]);

  function resetAll() {
    setQuery("");
    setActivePill("all");
    setSort("default");
  }

  const filtered = useMemo(() => {
    let list = products;

    if (activePill !== "all") {
      const pill = allPills.find((p) => p.keyword === activePill);
      if (pill) {
        const kw = pill.keyword.toLowerCase().trim();
        const lbl = pill.label.toLowerCase().trim();
        list = list.filter((p) => {
          const pSub = (p.subCategory || "").toLowerCase().trim();
          const pCatName = (p.categoryName || "").toLowerCase().trim();
          const pName = (p.name || "").toLowerCase().trim();
          const pDesc = (p.description || "").toLowerCase().trim();
          return (
            pSub === kw ||
            pSub === lbl ||
            pSub.includes(kw) ||
            (kw.length > 2 && kw.includes(pSub)) ||
            pCatName.includes(kw) ||
            pName.includes(kw) ||
            pDesc.includes(kw)
          );
        });
      }
    }

    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          (p.subCategory && p.subCategory.toLowerCase().includes(q))
      );
    }

    if (sort !== "default") {
      list = [...list].sort((a, b) => {
        const pa = a.price ?? a.minPrice ?? a.variants?.[0]?.price ?? 0;
        const pb = b.price ?? b.minPrice ?? b.variants?.[0]?.price ?? 0;
        return sort === "price-asc" ? pa - pb : pb - pa;
      });
    }

    return list;
  }, [products, allPills, activePill, query, sort]);

  return (
    <div className="relative bg-[#FFF9F6] w-full flex-grow font-sans -mt-[76px] sm:-mt-[82px] pt-[76px] sm:pt-[82px]">
      <HeroBackgroundLayers subtle />
      <div className="relative z-10 w-full max-w-[1320px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-4 sm:space-y-6">
        {/* Top Title + Search Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-baseline gap-3">
            <h1 className="font-display text-3xl sm:text-[42px] font-bold text-[#36130D] tracking-tight leading-none">
              {allLabel}
            </h1>
            <span className="text-sm text-[#75534F] font-normal">
              {filtered.length} {filtered.length === 1 ? "item" : "items"}
            </span>
          </div>

          <label className="flex items-center gap-2.5 w-full sm:w-[360px] md:w-[420px] border border-[#EBC9C4] focus-within:border-[#A71349] rounded-[12px] px-3.5 py-2.5 bg-transparent transition-colors">
            <span className="material-symbols-outlined text-[#A71349] text-xl shrink-0">
              search
            </span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full min-w-0 bg-transparent border-0 text-sm text-[#36130D] placeholder-[#75534F] outline-none"
              suppressHydrationWarning
            />
          </label>
        </div>

        {/* Filter Tabs + Sort Row */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0 flex-nowrap sm:flex-wrap py-0.5">
            <button
              type="button"
              onClick={() => setActivePill("all")}
              className={`shrink-0 px-4 py-2 rounded-[10px] border text-xs sm:text-sm transition-colors whitespace-nowrap cursor-pointer ${
                activePill === "all"
                  ? "bg-[#A71349] border-[#A71349] text-white font-semibold"
                  : "bg-transparent border-[#EBC9C4] text-[#36130D] hover:bg-[#FAE6E6] font-medium"
              }`}
              suppressHydrationWarning
            >
              {allLabel}
            </button>
            {allPills.map((pill) => {
              const isActive = activePill === pill.keyword;
              return (
                <button
                  key={pill.keyword}
                  type="button"
                  onClick={() => setActivePill(pill.keyword)}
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

          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            {!isInquiryOnly && (
              <label className="flex items-center gap-1.5 border border-[#EBC9C4] rounded-[10px] px-3 py-2 text-xs sm:text-sm text-[#36130D] bg-transparent">
                <span className="text-[#75534F]">Sort:</span>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as typeof sort)}
                  className="bg-transparent border-0 font-medium text-[#36130D] outline-none cursor-pointer pr-1"
                  suppressHydrationWarning
                >
                  <option value="default">Featured</option>
                  <option value="price-asc">Price: low to high</option>
                  <option value="price-desc">Price: high to low</option>
                </select>
              </label>
            )}

            {(activePill !== "all" || query || sort !== "default") && (
              <button
                type="button"
                onClick={resetAll}
                className="border border-[#EBC9C4] rounded-[10px] px-3.5 py-2 text-xs sm:text-sm text-[#36130D] hover:bg-[#FAE6E6] transition-colors cursor-pointer"
                suppressHydrationWarning
              >
                Reset
              </button>
            )}
          </div>
        </div>
        {filtered.length === 0 ? (
          <div className="text-center py-16 px-6 bg-[#FAF5EE] rounded-3xl border border-[#E6DBCE] max-w-lg mx-auto shadow-sm">
            <span className="material-symbols-outlined text-4xl text-[#962854] mb-3 block">cake</span>
            <h3 className="font-serif font-bold text-xl text-[#5B1E38] mb-2">
              No Items Currently in This Filter
            </h3>
            <p className="text-xs sm:text-sm text-[#7A6B72] mb-6 leading-relaxed">
              We prepare custom handcrafted cakes on demand. Contact our master bakers directly to design & order your custom cake!
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={resetAll}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#962854] text-[#962854] font-bold text-xs sm:text-sm hover:bg-[#FAF0F2] transition-all cursor-pointer"
              >
                Clear Filter
              </button>
              <Link
                href="/custom-cake"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#962854] text-white font-bold text-xs sm:text-sm hover:bg-[#7d1e44] transition-all shadow-md"
              >
                Request Custom Cake
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            {filtered.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
