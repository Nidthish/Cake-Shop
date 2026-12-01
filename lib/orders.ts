import { getNeonSql } from "./neon";
import { prisma } from "./prisma";
import { sendOrderDeliveredEmail } from "./email";
import type { Order, OrderLineItem } from "@/types";

export class OrderConcurrencyError extends Error {
  code: string;
  constructor(message: string, code = "ORDER_CONCURRENCY_ERROR") {
    super(message);
    this.name = "OrderConcurrencyError";
    this.code = code;
  }
}

export interface OrderStore {
  create(order: Order): Promise<Order>;
  get(orderId: string): Promise<Order | null>;
  search(query: string): Promise<Order[]>;
  getByRazorpayOrderId(razorpayOrderId: string): Promise<Order | null>;
  getByIdempotencyKey(key: string): Promise<Order | null>;
  registerIdempotencyKey(key: string, orderId: string): Promise<void>;
  update(orderId: string, patch: Partial<Order>): Promise<Order | null>;
}

class HybridOrderStore implements OrderStore {
  private memoryOrders = new Map<string, Order>();
  private idempotencyMap = new Map<string, string>();
  private rzpIndex = new Map<string, string>();

  async create(order: Order): Promise<Order> {
    // 0. Ensure 4-digit delivery OTP is always generated and present
    if (!order.deliveryOtp) {
      order.deliveryOtp = generateDeliveryOtp();
    }
    if (order.deliveryOtpVerified === undefined) {
      order.deliveryOtpVerified = false;
    }

    // 1. Store in memory for instant synchronous lookup
    this.memoryOrders.set(order.id, order);
    if (order.razorpayOrderId) {
      this.rzpIndex.set(order.razorpayOrderId, order.id);
    }

    const hasEggless = order.items.some(
      (i) =>
        i.eggPreference === "eggless" ||
        i.weight?.toLowerCase().includes("eggless") ||
        i.name?.toLowerCase().includes("eggless")
    );

    const paymentMethodEnum =
      order.paymentMethod === "DIRECT" || order.paymentMethod === "COD" ? "COD" : "RAZORPAY";
    const paymentStatusEnum =
      order.paymentStatus === "PAID"
        ? "PAID"
        : order.paymentStatus === "PAYMENT_INITIATED"
        ? "INITIATED"
        : "PENDING";

    // 2. Execute Single-Transaction Checkout with Concurrency & Delivery Slot Capacity Locking
    let dbCommitted = false;
    try {
      await prisma.$transaction(
        async (tx) => {
          // --- STEP A: DELIVERY SLOT CAPACITY CHECK ---
          // Prevent kitchen overload and overselling of fresh bakery batches on peak / festive dates
          const MAX_ORDERS_PER_SLOT = 30; // Fulfillment capacity ceiling per delivery window
          if (order.schedule?.date && order.schedule?.timeSlot) {
            const slotDeliveryDate = new Date(order.schedule.date);
            if (!isNaN(slotDeliveryDate.getTime())) {
              const activeSlotOrders = await tx.order.count({
                where: {
                  deliveryDate: slotDeliveryDate,
                  deliveryTimeSlot: order.schedule.timeSlot,
                  status: { notIn: ["CANCELLED"] },
                },
              });

              if (activeSlotOrders >= MAX_ORDERS_PER_SLOT) {
                throw new OrderConcurrencyError(
                  `Delivery slot "${order.schedule.timeSlot}" on ${order.schedule.date} is fully booked (${activeSlotOrders}/${MAX_ORDERS_PER_SLOT}). Please select another delivery window.`,
                  "SLOT_CAPACITY_EXCEEDED"
                );
              }
            }
          }

          // --- STEP B: PESSIMISTIC CONCURRENCY ROW LOCKING ON ORDERED VARIANTS ---
          for (const item of order.items) {
            const product = await tx.product.findFirst({
              where: {
                OR: [
                  { slug: item.productId },
                  { productCode: item.productId },
                  { name: { equals: item.name, mode: "insensitive" } },
                ],
              },
              include: { variants: true },
            });

            if (product) {
              if (!product.isActive) {
                throw new OrderConcurrencyError(
                  `Item "${item.name}" is currently paused or unavailable.`,
                  "PRODUCT_UNAVAILABLE"
                );
              }

              const matchedVariant = product.variants.find(
                (v) => v.name.toLowerCase() === (item.weight || "").toLowerCase()
              );

              if (matchedVariant) {
                // Execute PostgreSQL pessimistic row lock (FOR UPDATE)
                try {
                  const locked = await tx.$queryRaw<Array<{ id: bigint; is_available: boolean }>>`
                    SELECT id, is_available
                    FROM product_variants
                    WHERE id = ${matchedVariant.id}
                    FOR UPDATE
                  `;
                  if (locked.length > 0 && !locked[0].is_available) {
                    throw new OrderConcurrencyError(
                      `Variant "${item.weight}" of "${item.name}" was just booked or is sold out.`,
                      "VARIANT_UNAVAILABLE"
                    );
                  }
                } catch (rawLockErr) {
                  if (rawLockErr instanceof OrderConcurrencyError) throw rawLockErr;
                  if (!matchedVariant.isAvailable) {
                    throw new OrderConcurrencyError(
                      `Variant "${item.weight}" of "${item.name}" is currently unavailable.`,
                      "VARIANT_UNAVAILABLE"
                    );
                  }
                }
              }
            }
          }

          // --- STEP C: ATOMIC CUSTOMER UPSERT ---
          const user = await tx.user.upsert({
            where: { email: order.customer.email.trim().toLowerCase() },
            update: {
              fullName: order.customer.fullName.trim(),
              phone: order.customer.phone.trim(),
            },
            create: {
              email: order.customer.email.trim().toLowerCase(),
              fullName: order.customer.fullName.trim(),
              phone: order.customer.phone.trim(),
              role: "CUSTOMER",
              isActive: true,
            },
          });

          // --- STEP D: ATOMIC ORDER CREATION / IDEMPOTENT UPSERT ---
          const deliveryDate = new Date(order.schedule.date);
          const safeDeliveryDate = isNaN(deliveryDate.getTime()) ? new Date() : deliveryDate;

          const existingDbOrder = await tx.order.findUnique({
            where: { orderNumber: order.id },
          });

          let createdOrder = existingDbOrder;
          if (!createdOrder) {
            createdOrder = await tx.order.create({
              data: {
                orderNumber: order.id,
                userId: user.id,
                customerName: order.customer.fullName.trim(),
                customerEmail: order.customer.email.trim().toLowerCase(),
                customerPhone: order.customer.phone.trim(),
                streetAddress: order.address.street.trim(),
                city: order.address.city.trim(),
                pincode: order.address.pincode.trim(),
                state: "Tamil Nadu",
                deliveryDate: safeDeliveryDate,
                deliveryTimeSlot: order.schedule.timeSlot.trim(),
                deliveryNotes: order.specialInstructions || null,
                hasEgglessItems: hasEggless,
                subtotal: order.subtotal,
                sgst: order.sgst,
                cgst: order.cgst,
                taxAmount: order.tax,
                deliveryFee: order.deliveryFee,
                discountAmount: 0.0,
                totalAmount: order.total,
                status: (order.orderStatus as any) || "CONFIRMED",
                deliveryOtp: order.deliveryOtp,
                deliveryOtpVerified: Boolean(order.deliveryOtpVerified),
              },
            });

            // --- STEP E: ATOMIC SNAPSHOT ORDER ITEMS ---
            for (const item of order.items) {
              const isEgglessItem =
                item.eggPreference === "eggless" ||
                item.weight?.toLowerCase().includes("eggless") ||
                Boolean(item.isEggless);

              const pMatch = await tx.product.findFirst({
                where: {
                  OR: [
                    { slug: item.productId },
                    { productCode: item.productId },
                    { name: { equals: item.name, mode: "insensitive" } },
                  ],
                },
                select: { id: true, productCode: true },
              });

              const prodId = pMatch?.id || BigInt(1);
              const prodCode = pMatch?.productCode || item.productId || "LLP-PRD";

              await tx.orderItem.create({
                data: {
                  orderId: createdOrder.id,
                  productId: prodId,
                  productCode: prodCode,
                  productName: item.name,
                  variantName: item.weight || "Standard",
                  isEggless: isEgglessItem,
                  quantity: item.quantity,
                  unitPrice: item.unitPrice,
                  lineTotal: item.lineTotal,
                  cakeMessage: item.cakeMessage || null,
                  offer: item.offer || null,
                },
              });
            }
          }

          // --- STEP F: ATOMIC PAYMENT RECORD INITIALIZATION ---
          let safeRzpOrderId = order.razorpayOrderId || null;
          if (safeRzpOrderId) {
            const existingRzp = await tx.payment.findFirst({
              where: {
                razorpayOrderId: safeRzpOrderId,
                orderId: { not: createdOrder.id },
              },
            });
            if (existingRzp) {
              safeRzpOrderId = `${safeRzpOrderId}_${Date.now()}`;
            }
          }

          await tx.payment.upsert({
            where: { orderId: createdOrder.id },
            update: {
              paymentMethod: paymentMethodEnum as any,
              paymentStatus: paymentStatusEnum as any,
              amount: order.total,
              razorpayOrderId: safeRzpOrderId || undefined,
              paidAt: paymentStatusEnum === "PAID" ? new Date() : undefined,
            },
            create: {
              orderId: createdOrder.id,
              paymentMethod: paymentMethodEnum as any,
              paymentStatus: paymentStatusEnum as any,
              currency: "INR",
              amount: order.total,
              razorpayOrderId: safeRzpOrderId,
              paidAt: paymentStatusEnum === "PAID" ? new Date() : null,
            },
          });

          console.log(`🔒 [Atomic Transaction] Order #${order.id} committed successfully in PostgreSQL!`);
          dbCommitted = true;
        },
        {
          maxWait: 5000,
          timeout: 10000,
        }
      );
    } catch (txError: any) {
      if (txError instanceof OrderConcurrencyError) {
        this.memoryOrders.delete(order.id);
        if (order.razorpayOrderId) this.rzpIndex.delete(order.razorpayOrderId);
        throw txError;
      }

      console.warn("⚠️ [Atomic Transaction Notice]:", txError?.message || txError);
      
      // Fallback: If Prisma encounters temporary driver pooling glitch, safely persist via direct Neon SQL
      if (!dbCommitted) {
        try {
          const sql = getNeonSql();
          if (sql) {
            const userRows = await sql`
              INSERT INTO users (email, full_name, phone, role, is_active, updated_at)
              VALUES (${order.customer.email}, ${order.customer.fullName}, ${order.customer.phone}, 'CUSTOMER', true, NOW())
              ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name, phone = EXCLUDED.phone, updated_at = NOW()
              RETURNING id
            `;
            const neonUserId = userRows[0]?.id;
            const existingOrder = await sql`SELECT id FROM orders WHERE order_number = ${order.id} LIMIT 1`;
            if (existingOrder.length === 0) {
              await sql`
                INSERT INTO orders (
                  order_number, user_id, customer_name, customer_email, customer_phone,
                  street_address, city, pincode, state, delivery_date, delivery_time_slot,
                  delivery_notes, has_eggless_items, subtotal, sgst, cgst, tax_amount,
                  delivery_fee, discount_amount, total_amount, status, delivery_otp, delivery_otp_verified, updated_at
                ) VALUES (
                  ${order.id}, ${neonUserId}, ${order.customer.fullName}, ${order.customer.email}, ${order.customer.phone},
                  ${order.address.street}, ${order.address.city}, ${order.address.pincode}, 'Tamil Nadu',
                  ${new Date(order.schedule.date)}, ${order.schedule.timeSlot}, ${order.specialInstructions || null}, ${hasEggless},
                  ${order.subtotal}, ${order.sgst}, ${order.cgst}, ${order.tax}, ${order.deliveryFee}, 0.00, ${order.total}, ${order.orderStatus || "CONFIRMED"},
                  ${order.deliveryOtp || null}, ${Boolean(order.deliveryOtpVerified)}, NOW()
                )
              `;
            }
          }
        } catch (fallbackErr) {
          console.warn("⚠️ [Fallback Notice]:", fallbackErr);
        }
      }
    }

    return order;

    return order;
  }

  async get(orderId: string): Promise<Order | null> {
    if (!orderId || typeof orderId !== "string") return null;
    const cleanId = orderId.trim().replace(/^#/, "");
    if (!cleanId) return null;

    let memory = this.memoryOrders.get(cleanId);
    if (!memory) {
      const lower = cleanId.toLowerCase();
      for (const [k, v] of this.memoryOrders.entries()) {
        if (k.toLowerCase() === lower) {
          memory = v;
          break;
        }
      }
    }
    if (memory) return memory;

    // Check Neon PostgreSQL
    try {
      const sql = getNeonSql();
      if (sql) {
        const rows = await sql`
          SELECT o.*, 
                 p.payment_method, p.payment_status, p.razorpay_order_id, p.razorpay_payment_id,
                 COALESCE(
                   json_agg(
                     json_build_object(
                       'productId', i.product_code,
                       'name', i.product_name,
                       'weight', i.variant_name,
                       'quantity', i.quantity,
                       'unitPrice', i.unit_price,
                       'lineTotal', i.line_total,
                       'isEggless', i.is_eggless,
                       'eggPreference', CASE WHEN i.is_eggless THEN 'eggless' ELSE 'egg' END,
                       'offer', i.offer,
                       'cakeMessage', i.cake_message
                     )
                   ) FILTER (WHERE i.id IS NOT NULL), '[]'
                 ) as items
          FROM orders o
          LEFT JOIN payments p ON p.order_id = o.id
          LEFT JOIN order_items i ON i.order_id = o.id
          WHERE o.order_number ILIKE ${cleanId} OR o.order_number = ${cleanId} OR o.id::text = ${cleanId}
          GROUP BY o.id, p.id
          LIMIT 1
        `;

        if (rows.length > 0) {
          const o = rows[0];
          return {
            id: o.order_number,
            items: o.items || [],
            customer: {
              fullName: o.customer_name,
              email: o.customer_email,
              phone: o.customer_phone,
            },
            address: {
              street: o.street_address,
              city: o.city,
              pincode: o.pincode,
            },
            schedule: {
              date: new Date(o.delivery_date).toISOString().split("T")[0],
              timeSlot: o.delivery_time_slot,
            },
            subtotal: Number(o.subtotal),
            sgst: Number(o.sgst),
            cgst: Number(o.cgst),
            tax: Number(o.tax_amount),
            deliveryFee: Number(o.delivery_fee),
            total: Number(o.total_amount),
            orderStatus: o.status,
            paymentStatus: o.payment_status || "PENDING",
            paymentMethod: o.payment_method || "COD",
            cakeMessage: o.cake_message || (Array.isArray(o.items) ? o.items.find((it: any) => it.cakeMessage)?.cakeMessage : undefined) || undefined,
            specialInstructions: o.delivery_notes || undefined,
            deliveryNotes: o.delivery_notes || undefined,
            razorpayOrderId: o.razorpay_order_id || undefined,
            razorpayPaymentId: o.razorpay_payment_id || undefined,
            deliveryOtp: o.delivery_otp || undefined,
            deliveryOtpVerified: Boolean(o.delivery_otp_verified),
            deliveryPartnerName: o.delivery_partner_name || undefined,
            deliveryPartnerPhone: o.delivery_partner_phone || undefined,
            cancellationReason: o.cancellation_reason || undefined,
            cancelledAt: o.cancelled_at ? new Date(o.cancelled_at).toISOString() : undefined,
            deliveredAt: o.delivered_at ? new Date(o.delivered_at).toISOString() : undefined,
            assignedAt: o.assigned_at ? new Date(o.assigned_at).toISOString() : undefined,
            createdAt: new Date(o.created_at).toISOString(),
            updatedAt: new Date(o.updated_at).toISOString(),
          };
        }
      }
    } catch {}

    return null;
  }

  async getByRazorpayOrderId(razorpayOrderId: string): Promise<Order | null> {
    const memoryId = this.rzpIndex.get(razorpayOrderId);
    if (memoryId) return this.get(memoryId);

    try {
      const sql = getNeonSql();
      if (sql) {
        const rows = await sql`
          SELECT o.order_number FROM payments p
          JOIN orders o ON o.id = p.order_id
          WHERE p.razorpay_order_id = ${razorpayOrderId}
          LIMIT 1
        `;
        if (rows.length > 0) {
          return this.get(rows[0].order_number);
        }
      }
    } catch {}

    return null;
  }

  async search(query: string): Promise<Order[]> {
    const clean = query.trim();
    if (!clean) return [];

    const resultsMap = new Map<string, Order>();

    // 1. Search in-memory
    for (const ord of this.memoryOrders.values()) {
      if (
        ord.id.toLowerCase().includes(clean.toLowerCase()) ||
        ord.customer.phone.includes(clean) ||
        ord.customer.email.toLowerCase().includes(clean.toLowerCase()) ||
        ord.customer.fullName.toLowerCase().includes(clean.toLowerCase())
      ) {
        resultsMap.set(ord.id, ord);
      }
    }

    // 2. Search Neon PostgreSQL
    try {
      const sql = getNeonSql();
      if (sql) {
        const pattern = `%${clean}%`;
        const rows = await sql`
          SELECT o.*, 
                 p.payment_method, p.payment_status, p.razorpay_order_id, p.razorpay_payment_id,
                 COALESCE(
                   json_agg(
                     json_build_object(
                       'productId', i.product_code,
                       'name', i.product_name,
                       'weight', i.variant_name,
                       'quantity', i.quantity,
                       'unitPrice', i.unit_price,
                       'lineTotal', i.line_total,
                       'eggPreference', CASE WHEN i.is_eggless THEN 'eggless' ELSE 'egg' END,
                       'cakeMessage', i.cake_message
                     )
                   ) FILTER (WHERE i.id IS NOT NULL), '[]'
                 ) as items
          FROM orders o
          LEFT JOIN payments p ON p.order_id = o.id
          LEFT JOIN order_items i ON i.order_id = o.id
          WHERE o.order_number ILIKE ${pattern}
             OR o.customer_phone ILIKE ${pattern}
             OR o.customer_email ILIKE ${pattern}
             OR o.customer_name ILIKE ${pattern}
          GROUP BY o.id, p.id
          ORDER BY o.created_at DESC
          LIMIT 20
        `;

        for (const o of rows) {
          if (!resultsMap.has(o.order_number)) {
            resultsMap.set(o.order_number, {
              id: o.order_number,
              items: o.items || [],
              customer: {
                fullName: o.customer_name,
                email: o.customer_email,
                phone: o.customer_phone,
              },
              address: {
                street: o.street_address,
                city: o.city,
                pincode: o.pincode,
              },
              schedule: {
                date: new Date(o.delivery_date).toISOString().split("T")[0],
                timeSlot: o.delivery_time_slot,
              },
              subtotal: Number(o.subtotal),
              sgst: Number(o.sgst),
              cgst: Number(o.cgst),
              tax: Number(o.tax_amount),
              deliveryFee: Number(o.delivery_fee),
              total: Number(o.total_amount),
              orderStatus: o.status,
              paymentStatus: o.payment_status || "PENDING",
              paymentMethod: o.payment_method || "COD",
              cakeMessage: o.cake_message || (Array.isArray(o.items) ? o.items.find((it: any) => it.cakeMessage)?.cakeMessage : undefined) || undefined,
              specialInstructions: o.delivery_notes || undefined,
              deliveryNotes: o.delivery_notes || undefined,
              razorpayOrderId: o.razorpay_order_id || undefined,
              razorpayPaymentId: o.razorpay_payment_id || undefined,
              deliveryOtp: o.delivery_otp || undefined,
              deliveryOtpVerified: Boolean(o.delivery_otp_verified),
              deliveryPartnerName: o.delivery_partner_name || undefined,
              deliveryPartnerPhone: o.delivery_partner_phone || undefined,
              cancellationReason: o.cancellation_reason || undefined,
              cancelledAt: o.cancelled_at ? new Date(o.cancelled_at).toISOString() : undefined,
              deliveredAt: o.delivered_at ? new Date(o.delivered_at).toISOString() : undefined,
              assignedAt: o.assigned_at ? new Date(o.assigned_at).toISOString() : undefined,
              createdAt: new Date(o.created_at).toISOString(),
              updatedAt: new Date(o.updated_at).toISOString(),
            });
          }
        }
      }
    } catch (e: any) {
      console.warn("⚠️ [Neon Search Notice]:", e?.message || e);
    }

    return Array.from(resultsMap.values());
  }

  async getByIdempotencyKey(key: string): Promise<Order | null> {
    const orderId = this.idempotencyMap.get(key);
    if (!orderId) return null;
    return this.get(orderId);
  }

  async registerIdempotencyKey(key: string, orderId: string): Promise<void> {
    this.idempotencyMap.set(key, orderId);
  }

  async update(orderId: string, patch: Partial<Order>): Promise<Order | null> {
    const existing = this.memoryOrders.get(orderId);
    if (existing) {
      const updated: Order = {
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      this.memoryOrders.set(orderId, updated);
      if (updated.razorpayOrderId) {
        this.rzpIndex.set(updated.razorpayOrderId, updated.id);
      }
    }

    const payStatus = patch.paymentStatus === "PAID" ? "PAID" : patch.paymentStatus;
    const paidAt = patch.paymentStatus === "PAID" ? new Date() : null;

    // 1. Update Neon PostgreSQL
    let neonUpdateDone = false;
    for (let attempt = 0; attempt < 2 && !neonUpdateDone; attempt++) {
      try {
        const sql = getNeonSql();
        if (sql) {
          const isNum = /^\d+$/.test(orderId);
          const dbStatus = patch.orderStatus === "PROCESSING" ? "CONFIRMED" : patch.orderStatus;
          const deliveredAtVal = patch.deliveredAt ? new Date(patch.deliveredAt) : (patch.orderStatus === "DELIVERED" ? new Date() : null);
          const cancelledAtVal = patch.cancelledAt ? new Date(patch.cancelledAt) : (patch.orderStatus === "CANCELLED" ? new Date() : null);
          const assignedAtVal = patch.assignedAt ? new Date(patch.assignedAt) : (patch.orderStatus === "OUT_FOR_DELIVERY" ? new Date() : null);

          // Update order status & delivery fields
          if (isNum) {
            await sql`
              UPDATE orders 
              SET 
                status = COALESCE(${dbStatus || null}, status),
                delivery_otp = COALESCE(${patch.deliveryOtp || null}, delivery_otp),
                delivery_otp_verified = CASE 
                  WHEN ${patch.deliveryOtpVerified !== undefined} THEN ${Boolean(patch.deliveryOtpVerified)} 
                  ELSE delivery_otp_verified 
                END,
                delivery_partner_name = COALESCE(${patch.deliveryPartnerName || null}, delivery_partner_name),
                delivery_partner_phone = COALESCE(${patch.deliveryPartnerPhone || null}, delivery_partner_phone),
                cancellation_reason = COALESCE(${patch.cancellationReason || null}, cancellation_reason),
                cancelled_at = COALESCE(${cancelledAtVal}, cancelled_at),
                delivered_at = COALESCE(${deliveredAtVal}, delivered_at),
                assigned_at = COALESCE(${assignedAtVal}, assigned_at),
                updated_at = NOW() 
              WHERE order_number = ${orderId} OR id = ${Number(orderId)}
            `;
          } else {
            await sql`
              UPDATE orders 
              SET 
                status = COALESCE(${dbStatus || null}, status),
                delivery_otp = COALESCE(${patch.deliveryOtp || null}, delivery_otp),
                delivery_otp_verified = CASE 
                  WHEN ${patch.deliveryOtpVerified !== undefined} THEN ${Boolean(patch.deliveryOtpVerified)} 
                  ELSE delivery_otp_verified 
                END,
                delivery_partner_name = COALESCE(${patch.deliveryPartnerName || null}, delivery_partner_name),
                delivery_partner_phone = COALESCE(${patch.deliveryPartnerPhone || null}, delivery_partner_phone),
                cancellation_reason = COALESCE(${patch.cancellationReason || null}, cancellation_reason),
                cancelled_at = COALESCE(${cancelledAtVal}, cancelled_at),
                delivered_at = COALESCE(${deliveredAtVal}, delivered_at),
                assigned_at = COALESCE(${assignedAtVal}, assigned_at),
                updated_at = NOW() 
              WHERE order_number = ${orderId}
            `;
          }

          if (patch.paymentStatus || patch.razorpayPaymentId) {
            if (isNum) {
              await sql`
                UPDATE payments 
                SET payment_status = COALESCE(${payStatus}, payment_status),
                    razorpay_payment_id = COALESCE(${patch.razorpayPaymentId || null}, razorpay_payment_id),
                    paid_at = COALESCE(${paidAt}, paid_at),
                    updated_at = NOW()
                WHERE order_id = (SELECT id FROM orders WHERE order_number = ${orderId} OR id = ${Number(orderId)} LIMIT 1)
              `;
            } else {
              await sql`
                UPDATE payments 
                SET payment_status = COALESCE(${payStatus}, payment_status),
                    razorpay_payment_id = COALESCE(${patch.razorpayPaymentId || null}, razorpay_payment_id),
                    paid_at = COALESCE(${paidAt}, paid_at),
                    updated_at = NOW()
                WHERE order_id = (SELECT id FROM orders WHERE order_number = ${orderId} LIMIT 1)
              `;
            }
          }
          neonUpdateDone = true;
        }
      } catch (e: any) {
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 400));
        } else {
          console.warn("⚠️ [Neon Update Notice]:", e?.message || e);
        }
      }
    }

    return this.get(orderId);
  }
}

const globalForOrders = globalThis as unknown as {
  __lollipopOrderStore?: OrderStore;
};

export const orderStore: OrderStore =
  globalForOrders.__lollipopOrderStore ??
  (globalForOrders.__lollipopOrderStore = new HybridOrderStore());

/**
 * Pillar 4: Single-Transaction Atomic Checkout with Concurrency & Delivery Slot Locking.
 * Bundles customer upsert, delivery slot validation, variant row lock, order creation,
 * line items snapshot, and payment intent initialization into a single atomic PostgreSQL commit.
 */
export async function createOrderAtomic(order: Order): Promise<Order> {
  return orderStore.create(order);
}

export function generateOrderId(): string {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `LLP-${dateStr}-${rand}`;
}

export function generateDeliveryOtp(): string {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

export async function getOrGenerateDeliveryOtp(orderId: string): Promise<{ otp: string; order: Order } | null> {
  const order = await orderStore.get(orderId);
  if (!order) return null;

  if (order.deliveryOtp) {
    return { otp: order.deliveryOtp, order };
  }

  const newOtp = generateDeliveryOtp();
  const updated = await orderStore.update(orderId, {
    deliveryOtp: newOtp,
    deliveryOtpVerified: false,
  });

  return { otp: newOtp, order: updated || order };
}

export async function verifyAndDeliverOrder(
  orderId: string,
  options: {
    otp?: string;
    partnerName?: string;
    partnerPhone?: string;
    bypassOtp?: boolean;
  } = {}
): Promise<{ success: boolean; error?: string; order?: Order | null }> {
  const order = await orderStore.get(orderId);
  if (!order) {
    return { success: false, error: "Order not found" };
  }

  if (order.orderStatus === "DELIVERED") {
    return { success: true, order, error: "Order is already marked as DELIVERED" };
  }

  if (order.orderStatus === "CANCELLED") {
    return { success: false, error: "Cannot deliver a cancelled order" };
  }

  // OTP check
  if (!options.bypassOtp) {
    if (!options.otp) {
      return { success: false, error: "Delivery OTP is required for confirmation" };
    }
    const cleanInput = options.otp.trim();
    if (!order.deliveryOtp || order.deliveryOtp !== cleanInput) {
      return { success: false, error: "Invalid delivery OTP. Please verify with the customer." };
    }
  }

  // Update order to DELIVERED
  const patch: Partial<Order> = {
    orderStatus: "DELIVERED",
    deliveryOtpVerified: true,
    deliveredAt: new Date().toISOString(),
    ...(options.partnerName && { deliveryPartnerName: options.partnerName }),
    ...(options.partnerPhone && { deliveryPartnerPhone: options.partnerPhone }),
  };

  // If COD, mark payment as completed upon cash delivery
  if (order.paymentMethod === "COD" || order.paymentStatus !== "PAID") {
    patch.paymentStatus = "PAID";
  }

  const updated = await orderStore.update(orderId, patch);
  const finalDeliveredOrder = updated || { ...order, ...patch };

  // Trigger customer delivery success email confirmation
  try {
    await Promise.race([
      sendOrderDeliveredEmail(finalDeliveredOrder as Order),
      new Promise((resolve) => setTimeout(resolve, 5000)),
    ]);
  } catch (emailErr) {
    console.error("❌ [Email Service] Failed to send order delivered email:", emailErr);
  }

  return { success: true, order: updated };
}

export async function cancelDeliveryOrder(
  orderId: string,
  reason: string,
  partnerName?: string
): Promise<{ success: boolean; error?: string; order?: Order | null }> {
  const order = await orderStore.get(orderId);
  if (!order) {
    return { success: false, error: "Order not found" };
  }

  if (order.orderStatus === "DELIVERED") {
    return { success: false, error: "Cannot cancel an already delivered order" };
  }

  const updated = await orderStore.update(orderId, {
    orderStatus: "CANCELLED",
    cancellationReason: reason || "Cancelled by delivery partner",
    cancelledAt: new Date().toISOString(),
    ...(partnerName && { deliveryPartnerName: partnerName }),
  });

  return { success: true, order: updated };
}

