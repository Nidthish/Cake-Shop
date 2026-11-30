import type { Metadata } from "next";
import { getDbProducts, getProductsByCategory } from "@/lib/products";
import CategoryPageClient from "@/components/products/CategoryPageClient";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "1st Birthday Cakes in Trichy | First Birthday Theme Cakes | Lollipop Cake Shop",
  description:
    "Celebrate your little one's special milestone with handcrafted 1st birthday theme cakes from Lollipop Cake Shop in Trichy.",
  alternates: {
    canonical: `${SITE_URL}/first-birthday`,
  },
  keywords: [
    "1st birthday cakes in Trichy",
    "first birthday cake Trichy",
    "baby smash cake Trichy",
    "safari birthday cake Trichy",
    "princess crown cake Trichy",
    "Lollipop Cake Shop birthday cakes",
  ],
  openGraph: {
    title: "1st Birthday Cakes in Trichy | First Birthday Theme Cakes | Lollipop Cake Shop",
    description:
      "Celebrate your little one's special milestone with handcrafted 1st birthday theme cakes from Lollipop Cake Shop in Trichy.",
    url: `${SITE_URL}/first-birthday`,
    siteName: "Lollipop Cake Shop",
    type: "website",
  },
};

const BIRTHDAY_PILLS = [
  { label: "Safari & Jungle", keyword: "safari" },
  { label: "Prince & Crown", keyword: "crown" },
  { label: "Fairy & Butterfly", keyword: "fairy" },
  { label: "Teddy Bear & Toys", keyword: "bear" },
  { label: "LED Floating Tier", keyword: "floating" },
];

export default async function Page() {
  const allProducts = await getDbProducts();
  const products = getProductsByCategory("first-birthday", allProducts);

  return (
    <CategoryPageClient
      products={products}
      pills={BIRTHDAY_PILLS}
        allLabel="All 1st Birthday Cakes"
        searchPlaceholder="Search Safari, Prince Crown, Fairy, Teddy Bear, Smash Cakes..."
      />
  );
}
