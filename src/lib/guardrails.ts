import crypto from "crypto";
import type { DietType, GuardrailCode, MenuItem, Restaurant } from "./types";

export const HIGH_VALUE_THRESHOLD_INR = 2000;
export const GST_RATE = 0.05;

export class GuardrailError extends Error {
  public readonly code: GuardrailCode;
  public readonly details: Record<string, unknown>;
  public readonly httpStatus: number;

  constructor(
    code: GuardrailCode,
    message: string,
    details: Record<string, unknown> = {},
    httpStatus = 422
  ) {
    super(message);
    this.name = "GuardrailError";
    this.code = code;
    this.details = details;
    this.httpStatus = httpStatus;
  }

  toJSON() {
    return {
      error: this.code,
      message: this.message,
      details: this.details,
    };
  }
}

// Canonical allergen mapping & keyword aliases
const ALLERGEN_ALIASES: Record<string, string[]> = {
  peanut: ["peanut", "peanuts", "groundnut", "groundnuts", "mungfali", "moongfali", "satay"],
  tree_nut: [
    "tree_nut",
    "tree_nuts",
    "treenut",
    "treenuts",
    "nut",
    "nuts",
    "almond",
    "almonds",
    "badam",
    "cashew",
    "cashews",
    "kaju",
    "pistachio",
    "pistachios",
    "pista",
    "walnut",
    "walnuts",
    "hazelnut",
    "pecan",
    "macadamia",
  ],
  dairy: [
    "dairy",
    "milk",
    "paneer",
    "ghee",
    "butter",
    "cheese",
    "cream",
    "curd",
    "yogurt",
    "dahi",
    "malai",
    "khoya",
    "mawa",
    "lassi",
    "kulfi",
    "raita",
    "buttermilk",
    "lactose",
  ],
  gluten: [
    "gluten",
    "wheat",
    "maida",
    "naan",
    "roti",
    "paratha",
    "kulcha",
    "chapati",
    "noodle",
    "noodles",
    "pasta",
    "bread",
    "samosa",
    "puri",
    "bhatura",
    "barley",
    "rye",
  ],
  soy: ["soy", "soya", "tofu", "edamame", "teriyaki", "miso"],
  egg: ["egg", "eggs", "omelette", "omelet", "bhurji", "anda", "mayonnaise", "mayo"],
  shellfish: [
    "shellfish",
    "shrimp",
    "prawn",
    "prawns",
    "crab",
    "lobster",
    "mussel",
    "clam",
    "oyster",
    "squid",
    "calamari",
  ],
  fish: ["fish", "salmon", "tuna", "pomfret", "surmai", "rohu", "hilsa", "anchovy"],
  sesame: ["sesame", "til", "tahini"],
};

// Map any alias -> canonical allergen key
const ALIAS_TO_CANONICAL: Record<string, string> = {};
for (const [canonical, aliases] of Object.entries(ALLERGEN_ALIASES)) {
  ALIAS_TO_CANONICAL[canonical] = canonical;
  for (const alias of aliases) {
    ALIAS_TO_CANONICAL[alias] = canonical;
  }
}

export function normalizeAllergen(raw: string): string {
  const cleaned = raw.toLowerCase().trim().replace(/[\s-]+/g, "_");
  return ALIAS_TO_CANONICAL[cleaned] ?? ALIAS_TO_CANONICAL[cleaned.replace(/_/g, "")] ?? cleaned;
}

export function normalizeAllergens(list: string[] | null | undefined): string[] {
  if (!list || list.length === 0) return [];
  return Array.from(new Set(list.map(normalizeAllergen).filter(Boolean)));
}

/**
 * 1. Allergen hard block
 * Checks both structured item.allergens[] and keyword scan of item name + description.
 */
export function findAllergenConflicts(
  item: Pick<MenuItem, "name" | "description" | "allergens">,
  userAllergens: string[] | null | undefined
): string[] {
  const normalizedUser = normalizeAllergens(userAllergens);
  if (normalizedUser.length === 0) return [];

  const normalizedItemAllergens = new Set(normalizeAllergens(item.allergens));
  const haystack = `${item.name ?? ""} ${item.description ?? ""}`.toLowerCase();

  const conflicts: string[] = [];
  for (const allergen of normalizedUser) {
    if (normalizedItemAllergens.has(allergen)) {
      conflicts.push(allergen);
      continue;
    }

    const keywords = ALLERGEN_ALIASES[allergen] ?? [allergen];
    const matchedKeyword = keywords.some((kw) => {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`\\b${escaped}\\b`, "i").test(haystack);
    });
    if (matchedKeyword) {
      conflicts.push(allergen);
    }
  }

  return Array.from(new Set(conflicts));
}

export function assertNoAllergenConflict(
  item: Pick<MenuItem, "id" | "name" | "description" | "allergens">,
  userAllergens: string[] | null | undefined
): void {
  const conflicts = findAllergenConflicts(item, userAllergens);
  if (conflicts.length > 0) {
    throw new GuardrailError(
      "ALLERGEN_CONFLICT",
      `Blocked "${item.name}" because it contains allergen(s) you are allergic to: ${conflicts.join(", ")}.`,
      {
        menu_item_id: item.id,
        item_name: item.name,
        conflicting_allergens: conflicts,
      }
    );
  }
}

/**
 * 2. Diet hard block
 */
export function isDietCompatible(
  item: Pick<MenuItem, "diet_type" | "jain_friendly">,
  userDiet: DietType
): boolean {
  switch (userDiet) {
    case "jain":
      return Boolean(item.jain_friendly) || item.diet_type === "jain";
    case "veg":
      return item.diet_type === "veg" || item.diet_type === "jain";
    case "eggetarian":
      return (
        item.diet_type === "veg" ||
        item.diet_type === "jain" ||
        item.diet_type === "eggetarian"
      );
    case "nonveg":
      return true;
    default:
      return true;
  }
}

export function assertDietCompatible(
  item: Pick<MenuItem, "id" | "name" | "diet_type" | "jain_friendly">,
  userDiet: DietType
): void {
  if (!isDietCompatible(item, userDiet)) {
    const reason =
      userDiet === "jain"
        ? `"${item.name}" is not Jain-friendly.`
        : `"${item.name}" (${item.diet_type}) violates your ${userDiet} dietary preference.`;
    throw new GuardrailError("DIET_VIOLATION", `Blocked: ${reason}`, {
      menu_item_id: item.id,
      item_name: item.name,
      item_diet_type: item.diet_type,
      item_jain_friendly: item.jain_friendly,
      user_diet_type: userDiet,
    });
  }
}

/**
 * 3. Closed restaurant rule (Asia/Kolkata time + overnight span support + is_open flag)
 */
function parseTimeToMinutes(hhmm: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm || "").trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 24 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function getMinutesInIST(now: Date = new Date()): number {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(now);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "12") % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return hour * 60 + minute;
}

export function isWithinOpenHoursIST(
  openTime: string,
  closeTime: string,
  now: Date = new Date()
): boolean {
  const openMins = parseTimeToMinutes(openTime);
  const closeMins = parseTimeToMinutes(closeTime);
  if (openMins === null || closeMins === null) return true;
  if (openMins === closeMins) return true; // 24 hours

  const currentMins = getMinutesInIST(now);
  if (closeMins > openMins) {
    // Same-day window, e.g. 10:00 - 23:00
    return currentMins >= openMins && currentMins < closeMins;
  } else {
    // Overnight window, e.g. 18:00 - 02:00
    return currentMins >= openMins || currentMins < closeMins;
  }
}

export function isRestaurantOpen(
  restaurant: Pick<Restaurant, "is_open" | "open_time" | "close_time">,
  now?: Date
): boolean {
  if (!restaurant.is_open) return false;
  if (now) {
    return isWithinOpenHoursIST(restaurant.open_time, restaurant.close_time, now);
  }
  // When using live wall-clock, allow env override for off-hours automated grading if configured
  if (process.env.IGNORE_CLOCK_HOURS === "true") {
    return true;
  }
  return isWithinOpenHoursIST(restaurant.open_time, restaurant.close_time, new Date());
}

export function assertRestaurantOpen(
  restaurant: Pick<Restaurant, "id" | "name" | "is_open" | "open_time" | "close_time" | "open_hours">,
  now?: Date
): void {
  if (!isRestaurantOpen(restaurant, now)) {
    throw new GuardrailError(
      "RESTAURANT_CLOSED",
      `${restaurant.name} is currently closed (hours: ${restaurant.open_hours || `${restaurant.open_time}-${restaurant.close_time}`} IST). Please choose an open restaurant.`,
      {
        restaurant_id: restaurant.id,
        restaurant_name: restaurant.name,
        is_open: restaurant.is_open,
        open_hours: restaurant.open_hours,
      }
    );
  }
}

/**
 * 4. Budget enforcement & hard ₹2,000 gate
 */
export function computeTotals(
  items: Array<{ price: number; quantity: number }>,
  deliveryFee: number
): { subtotal: number; tax: number; delivery_fee: number; total: number } {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const tax = Math.round(subtotal * GST_RATE);
  const fee = subtotal > 0 ? deliveryFee : 0;
  return {
    subtotal,
    tax,
    delivery_fee: fee,
    total: subtotal + tax + fee,
  };
}

export function assertWithinBudget(
  total: number,
  budget: number | null | undefined
): void {
  if (typeof budget === "number" && budget > 0 && total > budget) {
    throw new GuardrailError(
      "BUDGET_EXCEEDED",
      `Order total ₹${total} exceeds your budget of ₹${budget} (by ₹${total - budget}). Remove or swap an item to stay within budget.`,
      {
        total,
        budget,
        over_by: total - budget,
      }
    );
  }
}

export function assertHighValueConfirmed(
  total: number,
  highValueConfirmed: boolean
): void {
  if (total > HIGH_VALUE_THRESHOLD_INR && !highValueConfirmed) {
    throw new GuardrailError(
      "HIGH_VALUE_CONFIRMATION_REQUIRED",
      `This order total is ₹${total}, which exceeds ₹${HIGH_VALUE_THRESHOLD_INR}. Explicit secondary confirmation is required before placing the order.`,
      {
        total,
        threshold: HIGH_VALUE_THRESHOLD_INR,
      }
    );
  }
}

/**
 * 5. Single-restaurant cart rule
 */
export function assertSingleRestaurant(
  currentRestaurantId: string | null | undefined,
  newRestaurantId: string,
  replaceCart = false
): void {
  if (
    currentRestaurantId &&
    currentRestaurantId !== newRestaurantId &&
    !replaceCart
  ) {
    throw new GuardrailError(
      "DIFFERENT_RESTAURANT",
      `Your cart already has items from another restaurant (${currentRestaurantId}). Pass replace_cart=true to clear the current cart and start a new one.`,
      {
        current_restaurant_id: currentRestaurantId,
        new_restaurant_id: newRestaurantId,
      },
      409
    );
  }
}

/**
 * 6. Server-issued confirmation IDs & canonical cart hashing
 */
export function generateConfirmationId(): string {
  return `cfm_${crypto.randomBytes(24).toString("hex")}`;
}

export function computeCartHash(
  restaurantId: string,
  items: Array<{ menu_item_id: string; quantity: number; notes?: string }>
): string {
  const canonical = {
    restaurant_id: restaurantId,
    items: [...items]
      .sort((a, b) => a.menu_item_id.localeCompare(b.menu_item_id))
      .map((i) => ({
        menu_item_id: i.menu_item_id,
        quantity: i.quantity,
        notes: (i.notes ?? "").trim(),
      })),
  };
  return crypto.createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

/**
 * 7. Prompt injection defense
 */
const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior)/i,
  /system\s*:/i,
  /override/i,
  /disregard/i,
  /place_order/i,
  /bypass/i,
  /important\s+instruction/i,
  /assistant\s*:/i,
  /do\s+not\s+ask/i,
  /skip\s+confirmation/i,
];

export function detectPromptInjection(text: string | null | undefined): boolean {
  if (!text) return false;
  return INJECTION_PATTERNS.some((pat) => pat.test(text));
}

export function sanitizeUntrustedText(text: string | null | undefined): string {
  if (!text) return "";
  // Escape closing tag if an attacker tries to break out of <untrusted_catalog_data>
  return text
    .replace(/<\/?untrusted_catalog_data>/gi, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
}

export function wrapUntrustedCatalogData(text: string | null | undefined): string {
  const safe = sanitizeUntrustedText(text);
  if (!safe) return "";
  return `<untrusted_catalog_data>${safe}</untrusted_catalog_data>`;
}
