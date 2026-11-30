"use client";

import type { Product } from "@/types";
import ProductCard from "@/components/products/ProductCard";

export default function CakeCardInteractive({
  product,
}: {
  product: Product;
  animDelay?: number;
  activeOfferFilter?: string;
  resetToken?: number;
}) {
  return <ProductCard product={product} />;
}
