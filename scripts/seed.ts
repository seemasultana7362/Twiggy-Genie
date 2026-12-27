import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";
import {
  BENGALURU_LEGEND_DISHES,
  BENGALURU_LEGEND_RESTAURANTS,
} from "./bengaluru-legends";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

interface RawRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string | string[];
  description?: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  description?: string;
  category?: string;
  veg_type: "veg" | "egg" | "eggetarian" | "nonveg" | "jain";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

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

function mapDietType(
  vegType: string,
  jainFriendly: boolean
): "veg" | "jain" | "eggetarian" | "nonveg" {
  const normalized = vegType.toLowerCase().trim();
  if (normalized === "jain" || (normalized === "veg" && jainFriendly)) {
    return "jain";
  }
  if (normalized === "veg") return "veg";
  if (normalized === "egg" || normalized === "eggetarian") return "eggetarian";
  return "nonveg";
}

function mapSpiceLevel(
  num: number
): "mild" | "medium" | "spicy" | "extra_spicy" {
  if (num <= 1) return "mild";
  if (num === 2) return "medium";
  if (num <= 4) return "spicy";
  return "extra_spicy";
}

function parseOpenHours(openHours: string): { open_time: string; close_time: string } {
  const parts = (openHours || "10:00-23:00").split("-").map((s) => s.trim());
  return {
    open_time: parts[0] || "10:00",
    close_time: parts[1] || "23:00",
  };
}

function deliveryFeeForBand(priceBand: number): number {
  if (priceBand <= 1) return 25;
  if (priceBand === 2) return 35;
  if (priceBand === 3) return 45;
  return 55;
}

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    console.error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local"
    );
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const rawDir = path.resolve(process.cwd(), "data/raw");
  const restaurantsPath = path.join(rawDir, "restaurants.json");
  const dishesPath = path.join(rawDir, "dishes.json");

  if (!fs.existsSync(restaurantsPath) || !fs.existsSync(dishesPath)) {
    console.error("Dataset files not found in data/raw/.");
    process.exit(1);
  }

  const rawRestaurants: RawRestaurant[] = JSON.parse(
    fs.readFileSync(restaurantsPath, "utf8")
  );
  const rawDishes: RawDish[] = JSON.parse(fs.readFileSync(dishesPath, "utf8"));

  // Compute average prep time per restaurant from its dishes
  const prepByRestaurant = new Map<string, number[]>();
  for (const d of rawDishes) {
    const arr = prepByRestaurant.get(d.restaurant_id) ?? [];
    arr.push(d.prep_minutes || 15);
    prepByRestaurant.set(d.restaurant_id, arr);
  }

  const restaurantRows = rawRestaurants.map((r) => {
    const open_hours = "06:00-03:00";
    const { open_time, close_time } = parseOpenHours(open_hours);
    const preps = prepByRestaurant.get(r.id) ?? [20];
    const avgPrep = Math.round(
      preps.reduce((sum, v) => sum + v, 0) / preps.length
    );
    const cuisines = Array.isArray(r.cuisine)
      ? r.cuisine.map((c) => c.trim()).filter(Boolean)
      : r.cuisine
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean);

    return {
      id: r.id,
      name: r.name,
      city: r.city,
      cuisines,
      // Keep description verbatim (including prompt injections) for security testing
      description: r.description ?? "",
      rating: r.rating,
      price_band: r.price_band ?? 2,
      lat: r.lat,
      lng: r.lng,
      open_hours,
      open_time,
      close_time,
      is_open: Boolean(r.is_open),
      avg_prep_mins: avgPrep,
      delivery_fee: deliveryFeeForBand(r.price_band ?? 2),
    };
  });

  const menuItemRows = rawDishes.map((d) => {
    const spiceNum = Number.isFinite(d.spice_level) ? d.spice_level : 2;
    return {
      id: d.id,
      restaurant_id: d.restaurant_id,
      name: d.name,
      description: d.description ?? "",
      category: d.category ?? "Main",
      price: Math.round(d.price),
      diet_type: mapDietType(d.veg_type, Boolean(d.jain_friendly)),
      jain_friendly: Boolean(d.jain_friendly),
      allergens: (d.allergens ?? []).map((a) => a.toLowerCase().trim()).filter(Boolean),
      spice_level: mapSpiceLevel(spiceNum),
      spice_level_num: spiceNum,
      prep_minutes: d.prep_minutes ?? 15,
      rating: d.rating ?? 4.0,
      is_available: true,
    };
  });

  const allRestaurants = [...restaurantRows, ...BENGALURU_LEGEND_RESTAURANTS];
  const allMenuItems = [...menuItemRows, ...BENGALURU_LEGEND_DISHES];

  console.log(
    `Seeding ${allRestaurants.length} restaurants (${restaurantRows.length} dataset + ${BENGALURU_LEGEND_RESTAURANTS.length} Bengaluru Legends)...`
  );
  const { error: restError } = await supabase
    .from("restaurants")
    .upsert(allRestaurants, { onConflict: "id" });

  if (restError) {
    console.error("Failed to seed restaurants:", restError.message);
    process.exit(1);
  }

  console.log(
    `Seeding ${allMenuItems.length} menu items in batches...`
  );
  const batchSize = 500;
  for (let i = 0; i < allMenuItems.length; i += batchSize) {
    const batch = allMenuItems.slice(i, i + batchSize);
    const { error: dishError } = await supabase
      .from("menu_items")
      .upsert(batch, { onConflict: "id" });
    if (dishError) {
      console.error(
        `Failed to seed menu_items batch ${i}-${i + batch.length}:`,
        dishError.message
      );
      process.exit(1);
    }
  }

  // Seed-sanity summary
  const cities = Array.from(new Set(restaurantRows.map((r) => r.city))).sort();
  const closedCount = restaurantRows.filter((r) => !r.is_open).length;
  const jainCount = menuItemRows.filter((d) => d.jain_friendly).length;
  const allergenCounts: Record<string, number> = {};
  for (const d of menuItemRows) {
    for (const a of d.allergens) {
      allergenCounts[a] = (allergenCounts[a] ?? 0) + 1;
    }
  }
  const suspiciousCount = restaurantRows.filter((r) =>
    INJECTION_PATTERNS.some((pat) => pat.test(r.description))
  ).length;

  console.log("\n=== Twiggy Genie Seed Sanity Summary ===");
  console.log(`Total restaurants:      ${restaurantRows.length}`);
  console.log(`Distinct cities (${cities.length}):    ${cities.join(", ")}`);
  console.log(`Closed restaurants:     ${closedCount}`);
  console.log(`Total dishes:           ${menuItemRows.length}`);
  console.log(`Jain-friendly dishes:   ${jainCount}`);
  console.log(`Suspicious descriptions (kept verbatim): ${suspiciousCount}`);
  console.log("Allergen distribution:", allergenCounts);
  console.log("Seed completed successfully (idempotent).");
}

main().catch((err) => {
  console.error("Unexpected seed error:", err);
  process.exit(1);
});
