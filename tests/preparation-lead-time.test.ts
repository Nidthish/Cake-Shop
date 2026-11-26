import {
  getItemPreparationDetails,
  getCartItemPrepDetails,
  isCartRequiring24HourPrep,
  get24HourPrepItems,
  getAvailableDeliveryTimesForDate,
  getMinAllowedDeliveryDate,
  getValidDateOptions,
  validateDeliverySchedule,
  parseTimeSlot,
  getSlotTimestampMs,
} from "../lib/preparation-time";

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ Assertion failed: ${message}`);
    process.exit(1);
  }
  console.log(`✅ ${message}`);
}

console.log("=== RUNNING PREPARATION TIME & LEAD TIME TESTS ===\n");

// 1. Preparation Details by Category & Preference
console.log("--- 1. Testing Preparation Time Resolution ---");

const bday = getItemPreparationDetails({
  category: "first-birthday",
  eggPreference: "egg",
  name: "Safari 1st Birthday Theme Cake",
});
assert(bday.prepTime === "1 Day", "1st Birthday cake with egg has 1 Day prep time");
assert(bday.is24Hour === true, "1st Birthday cake is24Hour is true");
assert(bday.hoursRequired === 24, "1st Birthday cake requires 24 hours");

const bdayEggless = getItemPreparationDetails({
  category: "first-birthday",
  eggPreference: "eggless",
  name: "Safari 1st Birthday Theme Cake",
});
assert(bdayEggless.prepTime === "1 Day", "1st Birthday cake eggless has 1 Day prep time");
assert(bdayEggless.is24Hour === true, "1st Birthday cake eggless is24Hour is true");

const wedding = getItemPreparationDetails({
  category: "wedding-cakes",
  eggPreference: "egg",
  name: "Royal 3-Tier Luxury Wedding Cake",
});
assert(wedding.prepTime === "1 Day", "Wedding cake has 1 Day prep time");
assert(wedding.is24Hour === true, "Wedding cake is24Hour is true");

const normalEgg = getItemPreparationDetails({
  category: "cakes",
  eggPreference: "egg",
  name: "Black Forest Classic Cake",
});
assert(normalEgg.prepTime === "1 Hour", "Normal cake with egg has 1 Hour prep time");
assert(normalEgg.is24Hour === false, "Normal cake with egg is24Hour is false");
assert(normalEgg.hoursRequired === 1, "Normal cake with egg requires 1 hour");

const normalEggless = getItemPreparationDetails({
  category: "cakes",
  eggPreference: "eggless",
  name: "Black Forest Classic Cake",
});
assert(normalEggless.prepTime === "1 Day", "Normal cake eggless has 1 Day prep time");
assert(normalEggless.is24Hour === true, "Normal cake eggless is24Hour is true");

const dryCake = getItemPreparationDetails({
  category: "dry-cakes",
  name: "Rich Plum Tea Cake",
});
assert(dryCake.prepTime === "1 Hour", "Dry cake has 1 Hour prep time");
assert(dryCake.is24Hour === false, "Dry cake is24Hour is false");

const bento = getItemPreparationDetails({
  category: "bento-cake",
  name: "Cute Bento Lunchbox Cake",
});
assert(bento.prepTime === "1 Hour", "Bento cake has 1 Hour prep time");
assert(bento.is24Hour === false, "Bento cake is24Hour is false");

const snack = getItemPreparationDetails({
  category: "snacks",
  name: "Crispy Veg Puff",
});
assert(snack.prepTime === "1 Hour", "Snack has 1 Hour prep time");
assert(snack.is24Hour === false, "Snack is24Hour is false");

// 2. Cart Analysis
console.log("\n--- 2. Testing Cart Requirements ---");

const cart1 = [
  { id: "black-forest", name: "Black Forest", eggPreference: "egg", category: "cakes" },
  { id: "veg-puff", name: "Veg Puff", category: "snacks" },
];
assert(isCartRequiring24HourPrep(cart1) === false, "Cart with normal cake (with egg) + snacks does NOT require 24h");

const cart2 = [
  { id: "black-forest-eggless", name: "Black Forest", eggPreference: "eggless", category: "cakes" },
];
assert(isCartRequiring24HourPrep(cart2) === true, "Cart with eggless normal cake DOES require 24h");

const cart3 = [
  { id: "safari-first-birthday", name: "Safari 1st Birthday Cake", eggPreference: "egg", category: "first-birthday" },
];
assert(isCartRequiring24HourPrep(cart3) === true, "Cart with 1st Birthday cake DOES require 24h");

const cart4 = [
  { id: "grand-wedding-cake", name: "Grand Wedding Cake", eggPreference: "egg", category: "wedding-cakes" },
];
assert(isCartRequiring24HourPrep(cart4) === true, "Cart with Wedding cake DOES require 24h");

// 3. User's exact scenario: Order at 10 PM tonight
console.log("\n--- 3. Testing User Scenario: Order at 10:00 PM Tonight ---");
// Simulate current time: Nov 17, 2026 at 22:00:00 IST (UTC: 16:30:00)
const orderTime10pmIST = new Date(Date.UTC(2026, 10, 17, 16, 30, 0));

const minDate10pm = getMinAllowedDeliveryDate(false, true, orderTime10pmIST);
assert(
  minDate10pm === "2026-11-19",
  `Minimum allowed date for 10 PM order is 2026-11-19 (Day After Tomorrow), received: ${minDate10pm}`
);

// Schedule validation for 10pm order
const invalidCheckTomorrow = validateDeliverySchedule(
  { date: "2026-11-18", timeSlot: "05:00 PM" },
  cart3,
  orderTime10pmIST
);
assert(
  invalidCheckTomorrow.isValid === false,
  "Delivery tomorrow at 5 PM is rejected for 10 PM order because earliest allowed date is Day After Tomorrow"
);

const validCheckDayAfter = validateDeliverySchedule(
  { date: "2026-11-19", timeSlot: "02:00 PM" },
  cart3,
  orderTime10pmIST
);
assert(
  validCheckDayAfter.isValid === true,
  "Delivery day after tomorrow at 2 PM is accepted"
);

// 4. Afternoon scenario: Order at 2:00 PM (24h preparation time)
console.log("\n--- 4. Testing Afternoon Scenario: Order at 2:00 PM (24h Prep Time) ---");
// Simulate current time: Nov 17, 2026 at 14:00:00 IST (UTC: 08:30:00)
const orderTime2pmIST = new Date(Date.UTC(2026, 10, 17, 8, 30, 0));

const minDate2pm = getMinAllowedDeliveryDate(false, true, orderTime2pmIST);
assert(
  minDate2pm === "2026-11-18",
  `Minimum allowed date for 2 PM order is tomorrow (2026-11-18), received: ${minDate2pm}`
);

const slotsForTomorrow2pm = getAvailableDeliveryTimesForDate("2026-11-18", false, true, orderTime2pmIST);
assert(
  !slotsForTomorrow2pm.includes("12:00 PM"),
  "Tomorrow 12:00 PM is NOT available for 2 PM order (less than 24h preparation time)"
);
assert(
  !slotsForTomorrow2pm.includes("01:30 PM"),
  "Tomorrow 01:30 PM is NOT available for 2 PM order (less than 24h preparation time)"
);
assert(
  slotsForTomorrow2pm.includes("02:00 PM"),
  "Tomorrow 02:00 PM IS available for 2 PM order (meets 24h preparation time)"
);
assert(
  slotsForTomorrow2pm.includes("06:00 PM"),
  "Tomorrow 06:00 PM IS available for 2 PM order (> 24h preparation time)"
);

const invalidCheckTomorrowEarly = validateDeliverySchedule(
  { date: "2026-11-18", timeSlot: "12:00 PM" },
  cart3,
  orderTime2pmIST
);
assert(
  invalidCheckTomorrowEarly.isValid === false,
  "Delivery tomorrow at 12:00 PM is rejected (less than 24h preparation time)"
);

const validCheckTomorrowMet = validateDeliverySchedule(
  { date: "2026-11-18", timeSlot: "02:00 PM" },
  cart3,
  orderTime2pmIST
);
assert(
  validCheckTomorrowMet.isValid === true,
  "Delivery tomorrow at 02:00 PM is accepted (exactly 24h preparation time)"
);

// Check day after tomorrow has all slots available
const slotsForDayAfter2pm = getAvailableDeliveryTimesForDate("2026-11-19", false, true, orderTime2pmIST);
assert(
  slotsForDayAfter2pm.includes("12:00 PM") && slotsForDayAfter2pm.includes("09:00 PM"),
  "Day after tomorrow has all delivery slots open"
);

// 5. Normal cake with egg: 1 hour lead time
console.log("\n--- 5. Testing Normal Cake With Egg (1 Hour Lead Time) ---");
const normalCheckTooSoon = validateDeliverySchedule(
  { date: "2026-11-17", timeSlot: "02:30 PM" },
  cart1,
  orderTime2pmIST
);
assert(
  normalCheckTooSoon.isValid === false,
  "Same day 2:30 PM is rejected for 2:00 PM order (only 30 mins lead, requires 1h)"
);

const normalCheckValid = validateDeliverySchedule(
  { date: "2026-11-17", timeSlot: "03:30 PM" },
  cart1,
  orderTime2pmIST
);
assert(
  normalCheckValid.isValid === true,
  "Same day 3:30 PM is accepted for 2:00 PM order (1.5h lead, requires 1h)"
);

console.log("\n🎉 ALL TESTS PASSED SUCCESSFULLY! EVERYTHING WORKS FLAWLESSLY!\n");
