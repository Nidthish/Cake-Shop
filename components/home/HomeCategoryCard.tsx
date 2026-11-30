"use client";

/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import type { Product } from "@/types";
import { getMinimumPrice } from "@/lib/products";
import { getProductCardImage, getDummyFallbackImage } from "@/lib/dummy-images";

export default function HomeCategoryCard({ product }: { product: Product }) {
  const cardImage = getProductCardImage(product);
  const minPrice = getMinimumPrice(product);
  const minVariant =
    product.variants?.find((v) => v.price === minPrice) || product.variants?.[0];
  const minWeight = minVariant?.weight || "0.5 kg";

  return (
    <Link
      href={`/products/${product.id}`}
      className="product-card group bg-white border border-[#EBC9C4] hover:border-[#A71349] rounded-[10px] p-[6px] flex flex-col h-full cursor-pointer transition-all duration-300"
    >
      <div className="relative aspect-[1.04/1] w-full overflow-hidden rounded-[7px] bg-[#FFF9F6]">
        <img
          src={cardImage}
          alt={product.name}
          width={1024}
          height={1024}
          decoding="async"
          draggable={false}
          loading="lazy"
          className="w-full h-full object-cover object-[center_35%] rounded-[7px] group-hover:scale-105 transition-transform duration-500 select-none pointer-events-none"
          onError={(e) => {
            const fallback = getDummyFallbackImage(product);
            if ((e.target as HTMLImageElement).src !== fallback) {
              (e.target as HTMLImageElement).src = fallback;
            }
          }}
        />
      </div>

      <div className="flex-1 px-2 pt-3 pb-2 flex flex-col text-left">
        <h3
          className="font-sans text-[17px] sm:text-[20px] font-bold text-[#7A4232] group-hover:text-[#A71349] transition-colors leading-snug line-clamp-1 mb-3"
          title={product.name}
        >
          {product.name}
        </h3>

        <div className="mt-auto flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <strong className="price-display text-lg sm:text-[20px] font-bold text-[#A71349] font-sans">
              ₹{minPrice.toLocaleString("en-IN")}
            </strong>
            <span className="border-l border-[#EBC9C4] pl-2 text-xs sm:text-[13px] text-[#745953] font-medium">
              {minWeight}
            </span>
          </div>

          <span className="bg-[#A71349] group-hover:bg-[#86103B] text-white text-xs font-semibold px-3.5 py-2 rounded-[8px] transition-colors shrink-0">
            Choose size
          </span>
        </div>
      </div>
    </Link>
  );
}
