import type { Metadata } from "next";
import { getDbProducts, getProductsByCategory } from "@/lib/products";
import CategoryPageClient from "@/components/products/CategoryPageClient";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Bento Cakes in Trichy | Cute Korean Lunchbox Cakes | Lollipop Cake Shop",
  description:
    "Cute minimalist Korean lunchbox bento cakes piped with custom messages in Trichy from Lollipop Cake Shop.",
  alternates: {
    canonical: `${SITE_URL}/bento-cake`,
  },
  keywords: [
    "bento cakes in Trichy",
    "korean bento cake Trichy",
    "mini lunchbox cake Trichy",
    "cute bento cakes Trichy",
    "custom message cake Trichy",
    "Lollipop Cake Shop bento cake",
  ],
  openGraph: {
    title: "Bento Cakes in Trichy | Cute Korean Lunchbox Cakes | Lollipop Cake Shop",
    description:
      "Cute minimalist Korean lunchbox bento cakes piped with custom messages in Trichy from Lollipop Cake Shop.",
    url: `${SITE_URL}/bento-cake`,
    siteName: "Lollipop Cake Shop",
    type: "website",
  },
};

const BENTO_PILLS = [
  { label: "Chocolate & Nutella", keyword: "chocolate" },
  { label: "Lotus Biscoff", keyword: "biscoff" },
  { label: "Hearts & Love", keyword: "love" },
  { label: "Pastel & Butterfly", keyword: "butterfly" },
];

export default async function Page() {
  const allProducts = await getDbProducts();
  const products = getProductsByCategory("bento-cake", allProducts);

  return (
    <CategoryPageClient
      products={products}
      pills={BENTO_PILLS}
      allLabel="All Bento Cakes"
        searchPlaceholder="Search Chocolate, Nutella, Biscoff, Hearts, Pastel..."
      />
  );
}
