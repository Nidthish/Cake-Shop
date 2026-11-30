import type { Metadata } from "next";
import { getDbProducts } from "@/lib/products";
import SnacksCatalogClient from "@/components/products/SnacksCatalogClient";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Fresh Snacks & Pastries in Trichy | Lollipop Cake Shop",
  description:
    "Freshly baked puffs, rolls, brownies, cupcakes and savory snacks delivered daily in Trichy from Lollipop Cake Shop.",
  alternates: {
    canonical: `${SITE_URL}/snacks`,
  },
  keywords: [
    "snacks in Trichy",
    "fresh pastries Trichy",
    "online snacks shop in Trichy",
    "cupcakes Trichy",
    "brownies Trichy",
    "puff pastries Trichy",
    "Lollipop Cake Shop snacks",
  ],
  openGraph: {
    title: "Fresh Snacks & Pastries in Trichy | Lollipop Cake Shop",
    description:
      "Freshly baked puffs, rolls, brownies, cupcakes and savory snacks delivered daily in Trichy from Lollipop Cake Shop.",
    url: `${SITE_URL}/snacks`,
    siteName: "Lollipop Cake Shop",
    type: "website",
  },
};

export default async function Page() {
  const allProducts = await getDbProducts();
  const products = allProducts.filter((p) => p.category === "snacks");

  return <SnacksCatalogClient products={products} />;
}
