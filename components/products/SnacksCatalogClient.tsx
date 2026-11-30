"use client";

import { useMemo, useState } from "react";
import type { Product } from "@/types";
import ProductCard from "@/components/products/ProductCard";
import { HeroBackgroundLayers } from "@/components/home/HeroDecorations";

const SUB_CATEGORIES = [
  { label: "All Snacks & Pastries", value: "all" },
  { label: "Doughnuts", value: "Doughnuts" },
  { label: "Cup Cakes", value: "Cup Cakes" },
  { label: "Brownies", value: "Brownies" },
  { label: "Cookies", value: "Cookies" },
  { label: "Puffs", value: "Puffs" },
  { label: "Buns", value: "Buns" },
  { label: "Breads", value: "Breads" },
];

export default function SnacksCatalogClient({ products }: { products: Product[] }) {
  const [subCat, setSubCat] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"default" | "price-low" | "price-high">("default");

  const snackCategories = useMemo(() => {
    const list = [...SUB_CATEGORIES];
    const existingValues = new Set(list.map((c) => c.value.toLowerCase()));
    products.forEach((p) => {
      const sub = (p.subCategory || p.categoryName || "").trim();
      if (sub && sub.toLowerCase() !== "snacks" && sub.toLowerCase() !== "general") {
        const subLower = sub.toLowerCase();
        if (!existingValues.has(subLower)) {
          list.push({ label: sub, value: sub });
          existingValues.add(subLower);
        }
      }
    });
    return list;
  }, [products]);

  const filtered = useMemo(() => {
    let list = products;

    if (subCat !== "all") {
      list = list.filter(
        (p) => p.subCategory && p.subCategory.toLowerCase() === subCat.toLowerCase()
      );
    }

    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.subCategory && p.subCategory.toLowerCase().includes(q)) ||
          p.description.toLowerCase().includes(q)
      );
    }

    if (sort === "price-low") {
      list = [...list].sort(
        (a, b) => (a.price ?? a.minPrice ?? 0) - (b.price ?? b.minPrice ?? 0)
      );
    } else if (sort === "price-high") {
      list = [...list].sort(
        (a, b) => (b.price ?? b.minPrice ?? 0) - (a.price ?? a.minPrice ?? 0)
      );
    }

    return list;
  }, [products, subCat, query, sort]);

  function handleReset() {
    setSubCat("all");
    setQuery("");
    setSort("default");
  }

  return (
    <div className="relative bg-[#FFF9F6] w-full flex-grow font-sans -mt-[76px] sm:-mt-[82px] pt-[76px] sm:pt-[82px]">
      <HeroBackgroundLayers subtle />
      <main className="flex-grow w-full max-w-[1320px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 relative z-10 space-y-4 sm:space-y-6">
        {/* Top Title + Search Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-baseline gap-3">
            <h1 className="font-display text-3xl sm:text-[42px] font-bold text-[#36130D] tracking-tight leading-none">
              Shop snacks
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
              placeholder="Search Brownies, Doughnuts, Cupcakes, Puffs…"
              className="w-full min-w-0 bg-transparent border-0 text-sm text-[#36130D] placeholder-[#75534F] outline-none"
              suppressHydrationWarning
            />
          </label>
        </div>

        {/* Filter Tabs + Sort Row */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0 flex-nowrap sm:flex-wrap py-0.5">
            {snackCategories.map((cat) => {
              const isActive = subCat.toLowerCase() === cat.value.toLowerCase();
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setSubCat(cat.value)}
                  className={`shrink-0 px-4 py-2 rounded-[10px] border text-xs sm:text-sm transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? "bg-[#A71349] border-[#A71349] text-white font-semibold"
                      : "bg-transparent border-[#EBC9C4] text-[#36130D] hover:bg-[#FAE6E6] font-medium"
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            <label className="flex items-center gap-1.5 border border-[#EBC9C4] rounded-[10px] px-3 py-2 text-xs sm:text-sm text-[#36130D] bg-transparent">
              <span className="text-[#75534F]">Sort:</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
                className="bg-transparent border-0 font-medium text-[#36130D] outline-none cursor-pointer pr-1"
                suppressHydrationWarning
              >
                <option value="default">Featured</option>
                <option value="price-low">Price: low to high</option>
                <option value="price-high">Price: high to low</option>
              </select>
            </label>

            {(subCat !== "all" || query || sort !== "default") && (
              <button
                type="button"
                onClick={handleReset}
                className="border border-[#EBC9C4] rounded-[10px] px-3.5 py-2 text-xs sm:text-sm text-[#36130D] hover:bg-[#FAE6E6] transition-colors cursor-pointer"
                suppressHydrationWarning
              >
                Reset
              </button>
            )}
          </div>
        </div>
        {filtered.length === 0 ? (
          <div className="col-span-full py-16 text-center">
            <h3 className="font-display font-bold text-2xl text-[#5A2720]">No matching snacks found</h3>
            <button
              onClick={handleReset}
              className="mt-4 btn-primary text-xs uppercase tracking-wider py-2.5 px-6 rounded-xl"
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            {filtered.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
