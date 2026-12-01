import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { deleteFromR2, isR2Url } from "@/lib/r2";
import { invalidateProductCache } from "@/lib/products";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/admin/products/[id] — Get single product by ID
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getAuthenticatedAdmin(req);
    if (!admin) {
      return NextResponse.json({ success: false, error: "Unauthorized access." }, { status: 401 });
    }

    const { id } = await context.params;
    const productId = BigInt(id);

    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: {
        category: true,
        variants: true,
        offers: true,
      },
    });

    if (!product) {
      return NextResponse.json(
        { success: false, error: "Product not found" },
        { status: 404 }
      );
    }

    const catSlug = (product.category.slug || "").toLowerCase();
    let mainCategory = "cakes";
    if (
      product.productType === "SNACK" ||
      ["breads", "buns", "puffs", "cookies", "brownies", "cup-cakes", "doughnuts", "snacks"].includes(catSlug) ||
      catSlug.startsWith("snacks-") ||
      catSlug.startsWith("snacks--") ||
      catSlug.includes("-snack")
    ) {
      mainCategory = "snacks";
    } else if (catSlug.includes("dry")) {
      mainCategory = "dry-cakes";
    } else if (catSlug.includes("bento")) {
      mainCategory = "bento-cake";
    } else if (catSlug.includes("wedding")) {
      mainCategory = "wedding-cakes";
    } else if (catSlug.includes("1st") || catSlug.includes("first")) {
      mainCategory = "first-birthday";
    } else if (catSlug.includes("custom")) {
      mainCategory = "custom-cake";
    } else if (catSlug.includes("--")) {
      mainCategory = catSlug.split("--")[0];
    }

    const isBento = catSlug.includes("bento");
    const isCake = !["breads", "buns", "puffs", "cookies", "brownies", "cup-cakes", "doughnuts", "snacks"].includes(catSlug) && product.productType === "CAKE";
    const egglessAvailable = product.egglessAvailable !== undefined && product.egglessAvailable !== null
      ? Boolean(product.egglessAvailable)
      : (isBento ? false : isCake);

    const cleanSubCategory = (product.category.name || "").replace(/\s*\([^)]*\)$/, "");
    const isInquiryOnly = mainCategory === "first-birthday" || mainCategory === "wedding-cakes";

    return NextResponse.json({
      success: true,
      product: {
        id: product.id.toString(),
        slug: product.slug,
        productCode: product.productCode,
        name: product.name,
        category: mainCategory,
        categoryName: cleanSubCategory,
        subCategory: cleanSubCategory,
        description: product.description,
        imageName: product.imageName,
        badge: product.badge,
        rating: Number(product.rating),
        reviewCount: product.reviewCount,
        productType: product.productType,
        isActive: product.isActive,
        isInquiryOnly,
        egglessAvailable,
        variants: isInquiryOnly
          ? []
          : product.variants.map((v) => ({
              id: v.id.toString(),
              name: v.name,
              price: Number(v.price),
              weightValue: Number(v.weightValue),
              weightUnit: v.weightUnit,
              isEggless: v.isEggless,
              isAvailable: v.isAvailable,
              serves: v.serves,
              offer: v.offer || "",
            })),
      },
    });
  } catch (error: any) {
    console.error("[GET /api/admin/products/[id]] Error:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

// PUT /api/admin/products/[id] — Update product (isActive sales pause/resume, details, variants)
export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getAuthenticatedAdmin(req);
    if (!admin) {
      return NextResponse.json({ success: false, error: "Unauthorized access." }, { status: 401 });
    }

    const { id } = await context.params;
    const productId = BigInt(id);
    const body = await req.json();

    const existingProduct = await prisma.product.findUnique({
      where: { id: productId },
    });

    if (!existingProduct) {
      return NextResponse.json(
        { success: false, error: "Product not found" },
        { status: 404 }
      );
    }

    // 1. Partial Update: Toggle isActive (Pause / Resume Sales) - Allowed for both ADMIN & SUPERADMIN
    if (typeof body.isActive === "boolean" && Object.keys(body).length === 1) {
      const updated = await prisma.product.update({
        where: { id: productId },
        data: { isActive: body.isActive },
      });

      invalidateProductCache();

      return NextResponse.json({
        success: true,
        message: `Product sales ${updated.isActive ? "resumed" : "paused"} in Neon PostgreSQL database!`,
        product: {
          id: updated.id.toString(),
          isActive: updated.isActive,
        },
      });
    }

    // 2. Full Update: Name, Category, SubCategory, Description, Badge, Variants — SUPERADMIN Only!
    if (admin.role !== "SUPERADMIN") {
      return NextResponse.json(
        { success: false, error: "Access denied. Normal admins can only pause/resume sales, not edit product details." },
        { status: 403 }
      );
    }

    const {
      name,
      categorySlug,
      subCategory,
      description,
      imageName,
      badge,
      productType,
      isActive,
      egglessAvailable,
      variants,
    } = body;

    let categoryId = existingProduct.categoryId;

    if (categorySlug) {
      const subCat = (subCategory && subCategory.trim()) || "General";
      let targetCatName = subCat;
      let cleanSlug = targetCatName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)+/g, "");

      if (categorySlug !== "cakes") {
        cleanSlug = `${categorySlug}--${cleanSlug}`;
      }

      let category = await prisma.category.findFirst({
        where: {
          OR: [
            { slug: cleanSlug },
            { name: targetCatName },
          ],
        },
      });

      if (!category) {
        const nameTaken = await prisma.category.findUnique({ where: { name: targetCatName } });
        const finalName = nameTaken ? `${targetCatName} (${categorySlug})` : targetCatName;

        category = await prisma.category.create({
          data: {
            name: finalName,
            slug: cleanSlug,
            description: `${finalName} in ${categorySlug} collection`,
          },
        });
      }
      categoryId = category.id;
    }

    const hasAnyOffer = Array.isArray(variants) && variants.some((v: any) => v.isOffer1kgFree);
    let finalBadge = badge !== undefined ? badge : existingProduct.badge;
    if (hasAnyOffer) {
      if (!finalBadge || finalBadge === "") {
        finalBadge = "1kg Free Offer";
      }
    } else if (finalBadge === "1kg Free Offer") {
      finalBadge = null;
    }

    let cleanImageName = imageName || existingProduct.imageName;
    if (cleanImageName && cleanImageName.includes(".r2.dev/")) {
      cleanImageName = cleanImageName.replace(/https?:\/\/[a-z0-9-]+\.r2\.dev\//i, "https://images.lollipopcakeshop.in/");
    }
    if (cleanImageName && (cleanImageName.startsWith("data:") || cleanImageName.length > 450)) {
      if (cleanImageName.startsWith("data:")) {
        const subDir = categorySlug?.toLowerCase().includes("snack") ? "Snacks" : "cakes";
        cleanImageName = `/PRODUCT_IMAGES/${subDir}/product-${Date.now()}.jpg`;
      } else {
        cleanImageName = cleanImageName.substring(0, 450);
      }
    }

    // If the image changed and previous image was on Cloudflare R2, delete the previous image
    if (
      cleanImageName &&
      existingProduct.imageName &&
      cleanImageName !== existingProduct.imageName &&
      isR2Url(existingProduct.imageName)
    ) {
      deleteFromR2(existingProduct.imageName).catch((delErr) => {
        console.warn("Notice: Failed to delete previous R2 image on product update:", delErr?.message);
      });
    }

    const effectiveCatSlug = (categorySlug || "").toLowerCase();
    const effectiveProductType = productType || existingProduct.productType;
    const isCake = !["breads", "buns", "puffs", "cookies", "brownies", "cup-cakes", "doughnuts", "snacks"].includes(effectiveCatSlug) && effectiveProductType === "CAKE";
    const isBento = effectiveCatSlug.includes("bento");

    const finalEgglessAvailable = egglessAvailable !== undefined
      ? Boolean(egglessAvailable)
      : (existingProduct.egglessAvailable !== undefined && existingProduct.egglessAvailable !== null
          ? existingProduct.egglessAvailable
          : (isBento ? false : isCake));

    const updatedProduct = await prisma.product.update({
      where: { id: productId },
      data: {
        name: name || existingProduct.name,
        slug: name
          ? name.toLowerCase().replace(/[^a-z0-9]+/g, "-")
          : existingProduct.slug,
        categoryId,
        description:
          description !== undefined
            ? description
            : existingProduct.description,
        imageName: cleanImageName,
        badge: finalBadge,
        productType: productType || existingProduct.productType,
        isActive: typeof isActive === "boolean" ? isActive : existingProduct.isActive,
        egglessAvailable: finalEgglessAvailable,
      },
    });

    const isInquiryOnly =
      effectiveCatSlug === "first-birthday" ||
      effectiveCatSlug === "wedding-cakes" ||
      effectiveCatSlug.includes("1st") ||
      effectiveCatSlug.includes("first") ||
      effectiveCatSlug.includes("wedding");

    // Update variants if provided, or clear variants for inquiry-only cakes
    if (isInquiryOnly) {
      await prisma.productOffer.deleteMany({ where: { productId } });
      const existingVariants = await prisma.productVariant.findMany({
        where: { productId },
        include: { _count: { select: { orderItems: true } } },
      });
      for (const ev of existingVariants) {
        if (ev._count.orderItems === 0) {
          await prisma.productVariant.delete({ where: { id: ev.id } });
        } else {
          await prisma.productVariant.update({
            where: { id: ev.id },
            data: { price: 0, isAvailable: false },
          });
        }
      }
    } else if (Array.isArray(variants) && variants.length > 0) {
      // 1. Delete existing offers first to prevent Foreign Key constraint violation
      await prisma.productOffer.deleteMany({
        where: { productId },
      });

      // 2. Delete existing variants
      await prisma.productVariant.deleteMany({
        where: { productId },
      });

      // 3. Re-create variants
      let buy1kgVariantId: bigint | null = null;
      let free05kgVariantId: bigint | null = null;

      const buyVariantName = body.offerBuyVariant || "1kg";
      const freeVariantName = body.offerFreeVariant || "0.5kg";

      for (const v of variants) {
        const variant = await prisma.productVariant.create({
          data: {
            productId,
            name: v.name,
            price: v.price,
            weightValue: v.weightValue || 0.5,
            weightUnit: v.weightUnit || "kg",
            isEggless: v.isEggless !== undefined ? v.isEggless : true,
            isAvailable: true,
            serves: v.serves || "4-6 Servings",
            offer: isCake && v.offer ? v.offer.trim() : null,
          },
        });

        if (v.name.includes(buyVariantName) || v.name.includes("1kg") || v.isOffer1kgFree) {
          if (!buy1kgVariantId) buy1kgVariantId = variant.id;
        }
        if (v.name.includes(freeVariantName) || v.name.includes("0.5kg") || v.name.includes("500g")) {
          if (!free05kgVariantId) free05kgVariantId = variant.id;
        }
      }

      // 4. Re-create product offer if requested on any variant or hasOffer is true
      const shouldCreateOffer = (hasAnyOffer || Boolean(body.hasOffer)) && buy1kgVariantId && free05kgVariantId;
      if (shouldCreateOffer) {
        await prisma.productOffer.create({
          data: {
            productId,
            buyVariantId: buy1kgVariantId!,
            freeVariantId: free05kgVariantId!,
            buyQuantity: 1,
            freeQuantity: 1,
            isActive: true,
          },
        });
      }
    }

    invalidateProductCache();

    return NextResponse.json({
      success: true,
      message: `Product "${updatedProduct.name}" updated successfully in Neon PostgreSQL database!`,
    });
  } catch (error: any) {
    console.error("[PUT /api/admin/products/[id]] Error:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

// DELETE /api/admin/products/[id] — Delete product from database (SUPERADMIN only + Password "LollipopDLT")
export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getAuthenticatedAdmin(req);
    if (!admin || admin.role !== "SUPERADMIN") {
      return NextResponse.json({ success: false, error: "Access denied. Only Super Admins can delete products." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const authHeader = req.headers.get("x-delete-password") || "";
    const providedPassword = (body.password || authHeader || "").toString().trim();

    if (providedPassword !== "LollipopDLT") {
      return NextResponse.json(
        { success: false, error: "Incorrect deletion password. You must provide the correct password ('LollipopDLT') to delete cakes." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const productId = BigInt(id);

    // Fetch existing product to clean up Cloudflare R2 image if present
    const existingProduct = await prisma.product.findUnique({
      where: { id: productId },
      select: { imageName: true },
    });
    if (existingProduct?.imageName && isR2Url(existingProduct.imageName)) {
      deleteFromR2(existingProduct.imageName).catch((delErr) => {
        console.warn("Notice: Failed to delete image from R2 on product deletion:", delErr?.message);
      });
    }

    // Delete associated offers, order items, and variants first (foreign key constraints)
    await prisma.productOffer.deleteMany({ where: { productId } });
    await prisma.orderItem.deleteMany({ where: { productId } });
    await prisma.productVariant.deleteMany({ where: { productId } });
    await prisma.product.delete({ where: { id: productId } });

    invalidateProductCache();

    return NextResponse.json({
      success: true,
      message: "Product deleted successfully from Neon PostgreSQL database!",
    });
  } catch (error: any) {
    console.error("[DELETE /api/admin/products/[id]] Error:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
