"use client";

import { useMemo, useState } from "react";
import type { Product } from "@/types";
import ProductCard from "@/components/products/ProductCard";
import { HeroBackgroundLayers } from "@/components/home/HeroDecorations";

const SUB_PILLS = [
  { label: "All Dry Cakes", keyword: "all" },
  { label: "Plum Cakes", keyword: "plum" },
  { label: "Banana Cakes", keyword: "banana" },
  { label: "Tea Cakes", keyword: "tea" },
];

export default function DryCakesCatalogClient({
  allDryCakes,
}: {
  allDryCakes: Product[];
}) {
  const [currentKeyword, setCurrentKeyword] = useState("all");
  const [currentSearch, setCurrentSearch] = useState("");
  const [currentSort, setCurrentSort] = useState("default");

  const subPills = useMemo(() => {
    const list = [
      { label: "All Dry Cakes", keyword: "all" },
      { label: "Plum Cakes", keyword: "plum" },
      { label: "Banana Cakes", keyword: "banana" },
      { label: "Tea Cakes", keyword: "tea" },
      { label: "Walnut Cakes", keyword: "walnut" },
      { label: "Pudding Cakes", keyword: "pudding" },
    ];
    const existingKeywords = new Set(list.map((p) => p.keyword.toLowerCase()));
    const existingLabels = new Set(list.map((p) => p.label.toLowerCase()));

    allDryCakes.forEach((c) => {
      const sub = (c.subCategory || "").trim();
      if (sub && sub.toLowerCase() !== "dry cakes" && sub.toLowerCase() !== "general") {
        const subLower = sub.toLowerCase();
        if (!existingLabels.has(subLower) && !existingKeywords.has(subLower)) {
          list.push({ label: sub, keyword: subLower });
          existingLabels.add(subLower);
          existingKeywords.add(subLower);
        }
      }
    });
    return list;
  }, [allDryCakes]);

  function resetAll() {
    setCurrentKeyword("all");
    setCurrentSearch("");
    setCurrentSort("default");
  }

  const filteredDryCakes = useMemo(() => {
    let list = [...allDryCakes];

    if (currentKeyword !== "all") {
      const kw = currentKeyword.toLowerCase();
      list = list.filter(
        (p) =>
          (p.subCategory && p.subCategory.toLowerCase().includes(kw)) ||
          p.name.toLowerCase().includes(kw) ||
          p.description.toLowerCase().includes(kw)
      );
    }

    if (currentSearch.trim()) {
      const q = currentSearch.toLowerCase().trim();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      );
    }

    if (currentSort === "price-low") {
      list.sort(
        (a, b) =>
          (a.price || a.minPrice || a.variants?.[0]?.price || 0) -
          (b.price || b.minPrice || b.variants?.[0]?.price || 0)
      );
    } else if (currentSort === "price-high") {
      list.sort(
        (a, b) =>
          (b.price || b.minPrice || b.variants?.[0]?.price || 0) -
          (a.price || a.minPrice || a.variants?.[0]?.price || 0)
      );
    }

    return list;
  }, [allDryCakes, currentKeyword, currentSearch, currentSort]);

  return (
    <div className="relative bg-[#FFF9F6] w-full flex-grow font-sans -mt-[76px] sm:-mt-[82px] pt-[76px] sm:pt-[82px]">
      <HeroBackgroundLayers subtle />
      <main className="flex-grow w-full max-w-[1320px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 relative z-10 space-y-4 sm:space-y-6">
        {/* Top Title + Search Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-baseline gap-3">
            <h1 className="font-display text-3xl sm:text-[42px] font-bold text-[#36130D] tracking-tight leading-none">
              Shop dry cakes
            </h1>
            <span className="text-sm text-[#75534F] font-normal">
              {filteredDryCakes.length} {filteredDryCakes.length === 1 ? "cake" : "cakes"}
            </span>
          </div>

          <label className="flex items-center gap-2.5 w-full sm:w-[360px] md:w-[420px] border border-[#EBC9C4] focus-within:border-[#A71349] rounded-[12px] px-3.5 py-2.5 bg-transparent transition-colors">
            <span className="material-symbols-outlined text-[#A71349] text-xl shrink-0">
              search
            </span>
            <input
              type="search"
              value={currentSearch}
              onChange={(e) => setCurrentSearch(e.target.value)}
              placeholder="Search Plum Cake, Banana Cake, Tea Cake…"
              className="w-full min-w-0 bg-transparent border-0 text-sm text-[#36130D] placeholder-[#75534F] outline-none"
              suppressHydrationWarning
            />
          </label>
        </div>

        {/* Filter Tabs + Sort Row */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0 flex-nowrap sm:flex-wrap py-0.5">
            {subPills.map((pill) => {
              const isActive = currentKeyword === pill.keyword;
              return (
                <button
                  key={pill.keyword}
                  type="button"
                  onClick={() => setCurrentKeyword(pill.keyword)}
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
              </select>
            </label>

            {(currentKeyword !== "all" || currentSearch || currentSort !== "default") && (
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
        {filteredDryCakes.length === 0 ? (
          <div className="col-span-full py-16 text-center">
            <h3 className="font-display font-bold text-2xl text-[#5A2720]">
              No matching dry cakes found
            </h3>
            <button
              type="button"
              onClick={resetAll}
              className="mt-4 btn-primary text-xs uppercase tracking-wider py-2.5 px-6 rounded-xl"
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <div
            id="dry-cakes-grid"
            className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4"
          >
            {filteredDryCakes.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
