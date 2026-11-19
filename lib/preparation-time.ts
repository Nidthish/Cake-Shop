import productsData from "./products-data.json";

// ─────────────────────────────────────────────────────────────────────────────
// Lollipop Cake Shop: Preparation Time & Lead-Time Rules
//
// Rules Summary:
// 1. 1st Birthday Cakes & Wedding Cakes:
//    - ALWAYS require 1 Day (24 hours) preparation time, regardless of egg/eggless.
//    - Handcrafted bespoke decoration & multi-tiered structural chilling.
//
// 2. Normal Celebration Cakes:
//    - With Egg: 1 Hour preparation time (freshly baked to order).
//    - Eggless: 1 Day (24 hours) preparation time (specialized eggless batter
//      emulsification, slow bake & overnight chilling).
//
// 3. Dry Cakes (tea cakes, loafs):
//    - 1 Hour preparation time.
//
// 4. Bento Cakes:
//    - 1 Hour preparation time.
//
// 5. Snacks & Savories:
//    - 1 Hour preparation time.
//
// 6. Ordering & Delivery Restrictions:
//    - When any 1-day item is in the cart/order, delivery MUST be scheduled
//      at least 24 hours after the current order time.
//    - E.g.: If ordered at 10:00 PM, 24 hours completes at 10:00 PM next day.
//      Since shop delivery hours end at 09:00 PM, next day is NOT available.
//      Earliest available delivery is the day after tomorrow!
// ─────────────────────────────────────────────────────────────────────────────

export interface PreparationDetails {
  prepTime: "1 Day" | "1 Hour";
  is24Hour: boolean;
  hoursRequired: number; // 24 or 1
  badgeLabel: string;
  headline: string;
  description: string;
  shortNotice: string;
  leadTimeNote: string;
}

export const WITH_EGG_DELIVERY_TIMES: string[] = [
  "12:00 PM",
  "12:30 PM",
  "01:00 PM",
  "01:30 PM",
  "02:00 PM",
  "02:30 PM",
  "03:00 PM",
  "03:30 PM",
  "04:00 PM",
  "04:30 PM",
  "05:00 PM",
  "05:30 PM",
  "06:00 PM",
  "06:30 PM",
  "07:00 PM",
  "07:30 PM",
  "08:00 PM",
  "08:30 PM",
  "09:00 PM",
];

export const EGGLESS_DELIVERY_TIMES: string[] = [
  "01:00 PM",
  "01:30 PM",
  "02:00 PM",
  "02:30 PM",
  "03:00 PM",
  "03:30 PM",
  "04:00 PM",
  "04:30 PM",
  "05:00 PM",
  "05:30 PM",
  "06:00 PM",
  "06:30 PM",
  "07:00 PM",
  "07:30 PM",
  "08:00 PM",
  "08:30 PM",
  "09:00 PM",
];

/**
 * Normalizes category slugs and names
 */
export function normalizeCategory(cat?: string | null): string {
  if (!cat) return "";
  const clean = cat.toLowerCase().trim();
  if (clean.includes("1st") || clean.includes("first")) return "first-birthday";
  if (clean.includes("wedding")) return "wedding-cakes";
  if (clean.includes("dry")) return "dry-cakes";
  if (clean.includes("bento")) return "bento-cake";
  if (clean.includes("snack") || clean.includes("puff") || clean.includes("bun") || clean.includes("bread")) {
    return "snacks";
  }
  if (clean.includes("cake")) return "cakes";
  return clean;
}

/**
 * Checks if a category inherently requires 24-hour advance notice
 */
export function is24HourCategory(category?: string | null, name?: string | null): boolean {
  const normCat = normalizeCategory(category);
  if (normCat === "first-birthday" || normCat === "wedding-cakes") {
    return true;
  }
  const nameLower = (name || "").toLowerCase();
  if (
    nameLower.includes("1st birthday") ||
    nameLower.includes("first birthday") ||
    nameLower.includes("smash cake") ||
    nameLower.includes("wedding")
  ) {
    return true;
  }
  return false;
}

/**
 * Resolves comprehensive preparation details for any product given its
 * category, egg preference, name, and id.
 */
export function getItemPreparationDetails(params: {
  category?: string | null;
  eggPreference?: "eggless" | "egg" | string | null;
  isEggless?: boolean;
  name?: string | null;
  productId?: string | null;
}): PreparationDetails {
  const normCat = normalizeCategory(params.category);
  const isEggless =
    params.eggPreference === "eggless" || Boolean(params.isEggless);
  const nameLower = (params.name || "").toLowerCase();
  const idLower = (params.productId || "").toLowerCase();

  // 1. 1st Birthday Cakes (ALWAYS 1 Day / 24 Hours)
  if (
    normCat === "first-birthday" ||
    nameLower.includes("1st birthday") ||
    nameLower.includes("first birthday") ||
    nameLower.includes("smash cake") ||
    idLower.includes("first-birthday") ||
    idLower.includes("1st-birthday")
  ) {
    return {
      prepTime: "1 Day",
      is24Hour: true,
      hoursRequired: 24,
      badgeLabel: "1 Day Prep",
      headline: "Order 1 Day Prior (24h Notice)",
      description:
        "Handcrafted 1st birthday theme cakes require specialized sugarcraft, structural modeling, and setting. Must be ordered at least 24 hours prior.",
      shortNotice: "Prep Time: 1 Day",
      leadTimeNote: "1st Birthday theme cakes require 24 hours advance preparation.",
    };
  }

  // 2. Wedding Cakes (ALWAYS 1 Day / 24 Hours)
  if (
    normCat === "wedding-cakes" ||
    nameLower.includes("wedding") ||
    idLower.includes("wedding")
  ) {
    return {
      prepTime: "1 Day",
      is24Hour: true,
      hoursRequired: 24,
      badgeLabel: "1 Day Prep",
      headline: "Order 1 Day Prior (24h Notice)",
      description:
        "Tiered wedding cakes are handcrafted by master cake artists and require 24 hours advance notice for structured doweling, floral assembly, and chilling.",
      shortNotice: "Prep Time: 1 Day",
      leadTimeNote: "Wedding cakes require 24 hours advance preparation.",
    };
  }

  // 3. Eggless Normal Celebration Cakes (1 Day / 24 Hours)
  if (isEggless && (normCat === "cakes" || normCat === "" || normCat === "custom-cake")) {
    return {
      prepTime: "1 Day",
      is24Hour: true,
      hoursRequired: 24,
      badgeLabel: "1 Day Prep (Eggless)",
      headline: "Order 1 Day Prior for Eggless",
      description:
        "Eggless sponge requires specialized batter resting, slow moisture baking, and extended cooling to maintain rich crumb texture.",
      shortNotice: "Prep Time: 1 Day (Eggless)",
      leadTimeNote: "Eggless cakes require 24 hours advance preparation.",
    };
  }

  // 4. Normal Cakes With Egg (1 Hour)
  if (normCat === "cakes" || normCat === "" || normCat === "custom-cake") {
    return {
      prepTime: "1 Hour",
      is24Hour: false,
      hoursRequired: 1,
      badgeLabel: "1 Hour Prep",
      headline: "Freshly Baked in 1 Hour",
      description:
        "Baked fresh in our live ovens and ready for delivery or pickup in just 1 hour.",
      shortNotice: "Prep Time: 1 Hour",
      leadTimeNote: "Freshly baked to order (1 hour lead time).",
    };
  }

  // 5. Dry Cakes (1 Hour)
  if (normCat === "dry-cakes") {
    return {
      prepTime: "1 Hour",
      is24Hour: false,
      hoursRequired: 1,
      badgeLabel: "1 Hour Prep",
      headline: "Freshly Baked & Packed (1h)",
      description:
        "Traditional tea-time cakes, plum cakes, and sponge loafs freshly packed in 1 hour.",
      shortNotice: "Prep Time: 1 Hour",
      leadTimeNote: "Freshly packed in 1 hour.",
    };
  }

  // 6. Bento Cakes (1 Hour)
  if (normCat === "bento-cake") {
    return {
      prepTime: "1 Hour",
      is24Hour: false,
      hoursRequired: 1,
      badgeLabel: "1 Hour Prep",
      headline: "Fresh Bento Cake (1h)",
      description:
        "Hand-piped Korean lunchbox bento cake freshly iced and ready in 1 hour.",
      shortNotice: "Prep Time: 1 Hour",
      leadTimeNote: "Freshly piped in 1 hour.",
    };
  }

  // 7. Snacks & Pastries (1 Hour)
  if (normCat === "snacks") {
    return {
      prepTime: "1 Hour",
      is24Hour: false,
      hoursRequired: 1,
      badgeLabel: "1 Hour Prep",
      headline: "Freshly Prepared (1h)",
      description:
        "Hot savory puffs, buns, cookies, and sweet pastries prepared fresh in 1 hour.",
      shortNotice: "Prep Time: 1 Hour",
      leadTimeNote: "Prepared fresh in 1 hour.",
    };
  }

  // Fallback default
  if (isEggless) {
    return {
      prepTime: "1 Day",
      is24Hour: true,
      hoursRequired: 24,
      badgeLabel: "1 Day Prep",
      headline: "Order 1 Day Prior (24h Lead)",
      description: "Requires 24 hours advance notice for specialized baking.",
      shortNotice: "Prep Time: 1 Day",
      leadTimeNote: "Requires 24 hours advance preparation.",
    };
  }

  return {
    prepTime: "1 Hour",
    is24Hour: false,
    hoursRequired: 1,
    badgeLabel: "1 Hour Prep",
    headline: "Freshly Prepared in 1 Hour",
    description: "Prepared fresh in our kitchen within 1 hour.",
    shortNotice: "Prep Time: 1 Hour",
    leadTimeNote: "Freshly prepared in 1 hour.",
  };
}

export type LeadTimeCheckableItem = {
  id?: string;
  productId?: string;
  name?: string;
  weight?: string;
  eggPreference?: "eggless" | "egg" | string;
  isEggless?: boolean;
  category?: string;
  prepTime?: string;
};

/**
 * Resolves preparation details for a cart line item, inferring category
 * if missing using product catalog fallback.
 */
export function getCartItemPrepDetails(item: LeadTimeCheckableItem): PreparationDetails {
  let cat = item.category;
  const rawId = (item.id || item.productId || "").replace(/-eggless$/i, "").toLowerCase();

  if (!cat) {
    const found = (productsData as any[]).find(
      (p) => p.id?.toLowerCase() === rawId || p.slug?.toLowerCase() === rawId
    );
    if (found?.category) {
      cat = found.category;
    } else {
      const nameLower = (item.name || "").toLowerCase();
      if (nameLower.includes("1st birthday") || nameLower.includes("first birthday") || nameLower.includes("smash")) {
        cat = "first-birthday";
      } else if (nameLower.includes("wedding")) {
        cat = "wedding-cakes";
      } else if (nameLower.includes("bento")) {
        cat = "bento-cake";
      } else if (nameLower.includes("dry") || nameLower.includes("plum")) {
        cat = "dry-cakes";
      } else if (nameLower.includes("puff") || nameLower.includes("snack") || nameLower.includes("cookie") || nameLower.includes("bun")) {
        cat = "snacks";
      } else {
        cat = "cakes";
      }
    }
  }

  return getItemPreparationDetails({
    category: cat,
    eggPreference: item.eggPreference,
    isEggless: item.isEggless,
    name: item.name,
    productId: item.id || item.productId,
  });
}

/**
 * Returns true if the order/cart has at least one item requiring 24-hour preparation.
 */
export function isCartRequiring24HourPrep(items: LeadTimeCheckableItem[]): boolean {
  if (!Array.isArray(items) || items.length === 0) return false;
  return items.some((item) => getCartItemPrepDetails(item).is24Hour);
}

/**
 * Returns items in the cart that require 24 hours advance preparation.
 */
export function get24HourPrepItems(
  items: LeadTimeCheckableItem[]
): Array<{ id: string; name: string; reason: string }> {
  if (!Array.isArray(items)) return [];
  const list: Array<{ id: string; name: string; reason: string }> = [];

  for (const item of items) {
    const details = getCartItemPrepDetails(item);
    if (details.is24Hour) {
      const itemId = item.id || item.productId || "item";
      list.push({
        id: itemId,
        name: item.name || itemId,
        reason: details.leadTimeNote,
      });
    }
  }

  return list;
}

// ─────────────────────────────────────────────────────────────────────────────
// IST (Indian Standard Time) Scheduling & Lead Time Calculation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Parses time slot strings into 24-hour hours and minutes.
 * Handles: "12:00 PM", "01:30 PM", "09:00 PM", "14:30", etc.
 */
export function parseTimeSlot(str: string): { hours: number; minutes: number } | null {
  if (!str) return null;
  const match = str.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return null;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = (match[3] || "").toUpperCase();

  if (meridiem === "PM" && hours < 12) hours += 12;
  if (meridiem === "AM" && hours === 12) hours = 0;

  return { hours, minutes };
}

/**
 * Formats a Date into standard YYYY-MM-DD in Asia/Kolkata timezone
 */
export function getISTDateParts(d: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  hours: number;
  minutes: number;
  dateStr: string;
} {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(d);
  const map: Record<string, string> = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }

  const year = parseInt(map.year, 10);
  const month = parseInt(map.month, 10);
  const day = parseInt(map.day, 10);
  let hours = parseInt(map.hour, 10);
  if (hours === 24) hours = 0;
  const minutes = parseInt(map.minute, 10);
  const dateStr = `${map.year}-${map.month}-${map.day}`;

  return { year, month, day, hours, minutes, dateStr };
}

/**
 * Returns a Date object anchored to the specified dateStr ("YYYY-MM-DD")
 * and slot time in local/IST comparison terms.
 */
export function getSlotTimestampMs(dateStr: string, timeSlotStr: string): number | null {
  const parsed = parseTimeSlot(timeSlotStr);
  if (!parsed) return null;

  const [y, m, d] = dateStr.split("-").map(Number);
  if (isNaN(y) || isNaN(m) || isNaN(d)) return null;

  // Build a UTC timestamp using an explicit IST offset (+05:30 = 330 minutes)
  const istOffsetMinutes = 330;
  const utcMs = Date.UTC(y, m - 1, d, parsed.hours, parsed.minutes, 0) - istOffsetMinutes * 60 * 1000;
  return utcMs;
}

/**
 * Returns current timestamp in UTC ms representing the exact order instant
 */
export function getNowMs(customNow?: Date): number {
  return (customNow || new Date()).getTime();
}

/**
 * Computes the earliest valid delivery timestamp based on whether 24h lead is needed.
 * - has24HourPrep: true -> now + 24 hours
 * - has24HourPrep: false -> now + 1 hour
 */
export function getEarliestDeliveryMs(has24HourPrep: boolean, customNow?: Date): number {
  const nowMs = getNowMs(customNow);
  const leadHours = has24HourPrep ? 24 : 1;
  return nowMs + leadHours * 60 * 60 * 1000;
}

/**
 * Returns the list of available delivery slots for a given date.
 * - For past dates: returns empty array.
 * - For today: filters out any slots earlier than (now + 1 hour).
 * - For tomorrow or future dates: returns all standard slots (no slot-by-slot restrictions).
 */
export function getAvailableDeliveryTimesForDate(
  dateStr: string,
  hasEggless: boolean,
  has24HourPrep: boolean,
  customNow?: Date
): string[] {
  const allSlots = hasEggless ? EGGLESS_DELIVERY_TIMES : WITH_EGG_DELIVERY_TIMES;
  const now = customNow || new Date();
  const { dateStr: todayStr, hours: currentHours, minutes: currentMinutes } = getISTDateParts(now);

  if (dateStr < todayStr) {
    return [];
  }

  // Same-day check
  if (dateStr === todayStr) {
    // If order contains 24h items, today is not available
    if (has24HourPrep) {
      return [];
    }
    const currentTotalMinutes = currentHours * 60 + currentMinutes + 60; // 1 hour prep
    return allSlots.filter((slot) => {
      const parsed = parseTimeSlot(slot);
      if (!parsed) return false;
      const slotTotalMinutes = parsed.hours * 60 + parsed.minutes;
      return slotTotalMinutes >= currentTotalMinutes;
    });
  }

  // Tomorrow or any future date: all standard slots are available
  return allSlots;
}

/**
 * Formats a date string (YYYY-MM-DD) for display (e.g. "Tue, 17 Nov")
 */
export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export interface DateOption {
  dateStr: string;
  label: string;
  sub: string;
  availableSlotCount: number;
}

/**
 * Generates quick date chip options starting from minAllowedDeliveryDate.
 */
export function getValidDateOptions(
  hasEggless: boolean,
  has24HourPrep: boolean,
  customNow?: Date,
  count: number = 3
): DateOption[] {
  const now = customNow || new Date();
  const { dateStr: todayStr } = getISTDateParts(now);
  const minDate = getMinAllowedDeliveryDate(hasEggless, has24HourPrep, now);
  const options: DateOption[] = [];

  const [minY, minM, minD] = minDate.split("-").map(Number);
  const minDateObj = new Date(minY, minM - 1, minD, 12, 0, 0);

  const tomorrowObj = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const { dateStr: tomorrowStr } = getISTDateParts(tomorrowObj);
  const dayAfterObj = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
  const { dateStr: dayAfterStr } = getISTDateParts(dayAfterObj);

  for (let offset = 0; offset < count; offset++) {
    const target = new Date(minDateObj.getTime() + offset * 24 * 60 * 60 * 1000);
    const { dateStr } = getISTDateParts(target);

    let label = formatDisplayDate(dateStr);
    if (dateStr === todayStr) {
      label = "Today";
    } else if (dateStr === tomorrowStr) {
      label = "Tomorrow";
    } else if (dateStr === dayAfterStr) {
      label = "Day After";
    }

    options.push({
      dateStr,
      label,
      sub: formatDisplayDate(dateStr),
      availableSlotCount: hasEggless ? EGGLESS_DELIVERY_TIMES.length : WITH_EGG_DELIVERY_TIMES.length,
    });
  }

  return options;
}

/**
 * Computes the absolute minimum allowed date string (YYYY-MM-DD) for ordering.
 * - For 24-hour items (1st birthday, wedding cakes, eggless cakes):
 *   - Must be ordered at least 1 day in advance.
 *   - Deliveries end at 9:00 PM (21:00 IST).
 *   - If ordered at or after 9:00 PM (21:00 IST) (e.g., night at 10 PM),
 *     24 hours later completes after shop closing time tomorrow, so earliest
 *     delivery date is Day After Tomorrow (+2 days).
 *   - Otherwise, earliest delivery date is Tomorrow (+1 day).
 * - For standard 1-hour items:
 *   - Same-day delivery allowed until 8:00 PM (20:00 IST).
 *   - After 8:00 PM, earliest date is Tomorrow (+1 day).
 */
export function getMinAllowedDeliveryDate(
  hasEggless: boolean,
  has24HourPrep: boolean,
  customNow?: Date
): string {
  const now = customNow || new Date();
  const { hours } = getISTDateParts(now);

  if (has24HourPrep) {
    const isPastCutoff = hours >= 21;
    const daysToAdd = isPastCutoff ? 2 : 1;
    const target = new Date(now.getTime() + daysToAdd * 24 * 60 * 60 * 1000);
    return getISTDateParts(target).dateStr;
  }

  const isPastSameDayCutoff = hours >= 20;
  const daysToAdd = isPastSameDayCutoff ? 1 : 0;
  const target = new Date(now.getTime() + daysToAdd * 24 * 60 * 60 * 1000);
  return getISTDateParts(target).dateStr;
}

/**
 * Validates a chosen delivery schedule against cart items and lead-time constraints.
 */
export function validateDeliverySchedule(
  schedule: { date?: string; timeSlot?: string },
  items: LeadTimeCheckableItem[],
  customNow?: Date
): { isValid: boolean; error?: string } {
  if (!schedule?.date || !schedule?.timeSlot) {
    return { isValid: false, error: "Please select both a delivery date and a time slot." };
  }

  const now = customNow || new Date();
  const has24Hour = isCartRequiring24HourPrep(items);
  const hasEggless = items.some((i) => i.eggPreference === "eggless" || Boolean(i.isEggless));
  const minDate = getMinAllowedDeliveryDate(hasEggless, has24Hour, now);

  if (schedule.date < minDate) {
    const items24h = get24HourPrepItems(items);
    if (has24Hour && items24h.length > 0) {
      const itemNames = items24h.map((i) => i.name).join(", ");
      return {
        isValid: false,
        error: `Your order includes specialty items (${itemNames}) requiring 1 day advance preparation. Earliest delivery date is ${formatDisplayDate(minDate)}.`,
      };
    }
    return {
      isValid: false,
      error: `Earliest delivery date is ${formatDisplayDate(minDate)}.`,
    };
  }

  // Eggless opening constraint: Eggless deliveries start at 01:00 PM
  if (hasEggless) {
    const parsed = parseTimeSlot(schedule.timeSlot);
    if (parsed && parsed.hours < 13) {
      return {
        isValid: false,
        error: "For eggless cakes, deliveries start from 01:00 PM onwards.",
      };
    }
  }

  // Same-day order notice check
  const { dateStr: todayStr, hours: currentHours, minutes: currentMinutes } = getISTDateParts(now);
  if (schedule.date === todayStr) {
    const parsed = parseTimeSlot(schedule.timeSlot);
    if (parsed) {
      const currentTotalMinutes = currentHours * 60 + currentMinutes + 60; // 1 hour prep
      const slotTotalMinutes = parsed.hours * 60 + parsed.minutes;
      if (slotTotalMinutes < currentTotalMinutes - 5) {
        return {
          isValid: false,
          error: "Orders for today require at least 1 hour advance preparation time.",
        };
      }
    }
  }

  return { isValid: true };
}
