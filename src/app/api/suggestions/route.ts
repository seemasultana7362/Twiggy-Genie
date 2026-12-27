import { NextRequest, NextResponse } from "next/server";
import { resolveAuthenticatedUser } from "@/lib/auth";
import { getMinutesInIST } from "@/lib/guardrails";

export async function GET(req: NextRequest) {
  const auth = await resolveAuthenticatedUser(req);
  const city = req.nextUrl.searchParams.get("city") || auth?.profile.city || "Bengaluru";
  const diet = auth?.profile.diet_type || "veg";
  const budget = auth?.profile.default_budget || 500;

  const mins = getMinutesInIST(new Date());
  const hour = Math.floor(mins / 60);

  let mealSlot = "Dinner";
  let greeting = "Good evening";
  let chips: string[] = [];

  if (hour >= 6 && hour < 11) {
    mealSlot = "Breakfast";
    greeting = "Good morning";
    chips = [
      `Crispy masala dosa & filter coffee in ${city} under ₹${Math.min(budget, 350)}`,
      `Light ${diet} South Indian breakfast near me`,
      `High-protein healthy breakfast bowl in ${city}`,
    ];
  } else if (hour >= 11 && hour < 16) {
    mealSlot = "Lunch";
    greeting = "Good afternoon";
    chips = [
      `Quick ${diet} lunch thali in ${city} under ₹${budget}`,
      `Best rated biryani or rice bowl in ${city}`,
      `Something light and healthy for lunch`,
    ];
  } else if (hour >= 16 && hour < 19) {
    mealSlot = "Evening Snacks";
    greeting = "Good evening";
    chips = [
      `Evening street food snacks & chai in ${city} under ₹300`,
      `Sweet dessert cravings in ${city}`,
      `Quick spicy bites for tea time`,
    ];
  } else {
    mealSlot = "Dinner";
    greeting = "Good evening";
    chips = [
      `Comforting ${diet} dinner in ${city} under ₹${budget}`,
      `Spicy North Indian curry & breads in ${city}`,
      `Late-night open restaurants in ${city}`,
    ];
  }

  let weatherNote: string | null = null;
  const weatherKey = process.env.OPENWEATHER_API_KEY;
  if (weatherKey) {
    try {
      const resp = await fetch(
        `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)},IN&units=metric&appid=${weatherKey}`,
        { next: { revalidate: 1800 } }
      );
      if (resp.ok) {
        const w = await resp.json();
        const cond = (w.weather?.[0]?.main || "").toLowerCase();
        const temp = Math.round(w.main?.temp ?? 26);
        if (cond.includes("rain") || cond.includes("drizzle")) {
          weatherNote = `Rainy (${temp}°C) in ${city} — hot pakoras, soup, or chai weather!`;
          chips.unshift(`Rainy day comfort food in ${city} under ₹${budget}`);
        } else if (temp >= 33) {
          weatherNote = `Warm (${temp}°C) in ${city} — cool beverages, lassi, or light bowls recommended.`;
        } else {
          weatherNote = `${temp}°C in ${city}`;
        }
      }
    } catch {
      // Weather is optional; ignore failures
    }
  }

  return NextResponse.json({
    city,
    meal_slot: mealSlot,
    greeting,
    weather_note: weatherNote,
    suggestions: chips.slice(0, 4),
  });
}
