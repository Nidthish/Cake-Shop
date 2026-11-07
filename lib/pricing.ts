import { getProductById, getAuthoritativeProduct } from "@/lib/products";
import type { CreateOrderRequestItem, OrderLineItem, Product } from "@/types";

export const SGST_RATE = 0.025;
export const CGST_RATE = 0.025;
export const DELIVERY_FEE = 0; // "Handcrafted Delivery — FREE" in the original UI
export const MIN_ORDER_SUBTOTAL = 300; // Minimum order value required for all payment methods
export const COD_MIN_SUBTOTAL = 1000; // Cash on Delivery only available above ₹1,000

export class PricingError extends Error {
  code: string;
  constructor(message: string, code = "PRICING_ERROR") {
    super(message);
    this.code = code;
  }
}

export interface PricedOrder {
  lineItems: OrderLineItem[];
  subtotal: number;
  sgst: number;
  cgst: number;
  tax: number;
  deliveryFee: number;
  total: number;
}

/**
 * Recomputes the entire order total from scratch on the server, using only
 * product IDs, chosen weights, and quantities from the client.
 * 
 * Authoritative prices are resolved directly from the live PostgreSQL database
 * (or warm in-memory cache) to eliminate the split-brain data flaw.
 * Prices, discounts, and tax submitted from the client browser are completely ignored.
 */
export async function priceOrder(
  items: CreateOrderRequestItem[],
  customSource?: Product[]
): Promise<PricedOrder> {
  if (!Array.isArray(items) || items.length === 0) {
    throw new PricingError("Cart is empty.", "EMPTY_CART");
  }

  const lineItems: OrderLineItem[] = [];

  for (const item of items) {
    if (
      !item.productId ||
      typeof item.quantity !== "number" ||
      !Number.isFinite(item.quantity) ||
      item.quantity <= 0 ||
      item.quantity > 50
    ) {
      throw new PricingError(
        `Invalid item or quantity for product "${item.productId}".`,
        "INVALID_QUANTITY"
      );
    }

    // Resolve authoritative product: customSource > Live DB/Cache > Static JSON
    const product = customSource && customSource.length > 0
      ? getProductById(item.productId, customSource)
      : await getAuthoritativeProduct(item.productId);

    if (!product) {
      throw new PricingError(
        `Product "${item.productId}" is no longer available.`,
        "PRODUCT_NOT_FOUND"
      );
    }

    // Resolve the authoritative unit price for the requested weight/variant
    // directly from the server-side catalog — the client's price is ignored.
    let unitPrice: number | undefined;
    let resolvedWeight = item.weight;

    let matchedVariant = product.variants?.find((v) => 
      v.weight?.toLowerCase().trim() === item.weight?.toLowerCase().trim()
    );
    if (product.variants && product.variants.length > 0) {
      if (matchedVariant) {
        unitPrice = matchedVariant.price;
      } else {
        // Unknown/missing weight from the client — fall back to the first
        // variant rather than trusting an arbitrary client-supplied price.
        unitPrice = product.variants[0].price;
        resolvedWeight = product.variants[0].weight;
        matchedVariant = product.variants[0];
      }
    } else {
      unitPrice = product.price ?? product.minPrice;
    }

    if (unitPrice === undefined || !Number.isFinite(unitPrice)) {
      throw new PricingError(
        `Could not resolve a price for product "${item.productId}".`,
        "PRICE_UNRESOLVED"
      );
    }

    const lineTotal = Math.round(unitPrice * item.quantity * 100) / 100;
    const isEggless = item.eggPreference === "eggless" || Boolean(matchedVariant?.isEggless);
    // 1/2kg Free offer is strictly constrained to With Egg cakes only, NEVER for eggless cakes
    const resolvedOffer = isEggless ? undefined : (item.offer || matchedVariant?.offer || undefined);

    lineItems.push({
      productId: product.id,
      name: product.name,
      weight: resolvedWeight,
      quantity: item.quantity,
      unitPrice,
      lineTotal,
      isEggless,
      eggPreference: item.eggPreference || (isEggless ? "eggless" : "egg"),
      offer: resolvedOffer,
      cakeMessage: item.cakeMessage || undefined,
    });
  }

  const subtotal = round2(lineItems.reduce((sum, li) => sum + li.lineTotal, 0));

  if (subtotal < MIN_ORDER_SUBTOTAL) {
    throw new PricingError(
      `Minimum order value is ₹${MIN_ORDER_SUBTOTAL}. Please add ₹${MIN_ORDER_SUBTOTAL - subtotal} more to your cart to proceed.`,
      "MIN_ORDER_NOT_MET"
    );
  }

  const sgst = Math.round(subtotal * SGST_RATE);
  const cgst = Math.round(subtotal * CGST_RATE);
  const tax = sgst + cgst;
  const deliveryFee = DELIVERY_FEE;
  const total = round2(subtotal + tax + deliveryFee);

  if (total <= 0) {
    throw new PricingError("Order total must be greater than zero.", "INVALID_TOTAL");
  }

  return { lineItems, subtotal, sgst, cgst, tax, deliveryFee, total };
}

/**
 * Synchronous variant for callers or unit tests that already have products loaded
 */
export function priceOrderSync(
  items: CreateOrderRequestItem[],
  customSource?: Product[]
): PricedOrder {
  if (!Array.isArray(items) || items.length === 0) {
    throw new PricingError("Cart is empty.", "EMPTY_CART");
  }

  const lineItems: OrderLineItem[] = items.map((item) => {
    if (
      !item.productId ||
      typeof item.quantity !== "number" ||
      !Number.isFinite(item.quantity) ||
      item.quantity <= 0 ||
      item.quantity > 50
    ) {
      throw new PricingError(
        `Invalid item or quantity for product "${item.productId}".`,
        "INVALID_QUANTITY"
      );
    }

    const product = getProductById(item.productId, customSource);
    if (!product) {
      throw new PricingError(
        `Product "${item.productId}" is no longer available.`,
        "PRODUCT_NOT_FOUND"
      );
    }

    let unitPrice: number | undefined;
    let resolvedWeight = item.weight;

    let matchedVariant = product.variants?.find((v) => 
      v.weight?.toLowerCase().trim() === item.weight?.toLowerCase().trim()
    );
    if (product.variants && product.variants.length > 0) {
      if (matchedVariant) {
        unitPrice = matchedVariant.price;
      } else {
        unitPrice = product.variants[0].price;
        resolvedWeight = product.variants[0].weight;
        matchedVariant = product.variants[0];
      }
    } else {
      unitPrice = product.price ?? product.minPrice;
    }

    if (unitPrice === undefined || !Number.isFinite(unitPrice)) {
      throw new PricingError(
        `Could not resolve a price for product "${item.productId}".`,
        "PRICE_UNRESOLVED"
      );
    }

    const lineTotal = Math.round(unitPrice * item.quantity * 100) / 100;
    const isEggless = item.eggPreference === "eggless" || Boolean(matchedVariant?.isEggless);
    const resolvedOffer = isEggless ? undefined : (item.offer || matchedVariant?.offer || undefined);

    return {
      productId: product.id,
      name: product.name,
      weight: resolvedWeight,
      quantity: item.quantity,
      unitPrice,
      lineTotal,
      isEggless,
      eggPreference: item.eggPreference || (isEggless ? "eggless" : "egg"),
      offer: resolvedOffer,
      cakeMessage: item.cakeMessage || undefined,
    };
  });

  const subtotal = round2(lineItems.reduce((sum, li) => sum + li.lineTotal, 0));

  if (subtotal < MIN_ORDER_SUBTOTAL) {
    throw new PricingError(
      `Minimum order value is ₹${MIN_ORDER_SUBTOTAL}. Please add ₹${MIN_ORDER_SUBTOTAL - subtotal} more to your cart to proceed.`,
      "MIN_ORDER_NOT_MET"
    );
  }

  const sgst = Math.round(subtotal * SGST_RATE);
  const cgst = Math.round(subtotal * CGST_RATE);
  const tax = sgst + cgst;
  const deliveryFee = DELIVERY_FEE;
  const total = round2(subtotal + tax + deliveryFee);

  if (total <= 0) {
    throw new PricingError("Order total must be greater than zero.", "INVALID_TOTAL");
  }

  return { lineItems, subtotal, sgst, cgst, tax, deliveryFee, total };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
