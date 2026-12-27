import { NextRequest, NextResponse } from "next/server";
import { resolveAuthenticatedUser } from "@/lib/auth";
import { getMinutesInIST } from "@/lib/guardrails";
import { getCityCenter } from "@/lib/eta";

function describeWmoCode(code: number): { label: string; isRain: boolean } {
  if (code >= 51 && code <= 99) return { label: "Rainy", isRain: true };
  if (code >= 45 && code <= 48) return { label: "Misty", isRain: false };
  if (code >= 1 && code <= 3) return { label: "Partly cloudy", isRain: false };
  return { label: "Clear", isRain: false };
}

export async function GET(req: NextRequest) {
  const auth = await resolveAuthenticatedUser(req);
  const city =
    req.nextUrl.searchParams.get("city") || auth?.profile.city || "Bengaluru";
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
  try {
    const { lat, lng } = getCityCenter(city);
    const resp = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code&timezone=Asia%2FKolkata`,
      { next: { revalidate: 1800 } }
    );
    if (resp.ok) {
      const w = await resp.json();
      const temp = Math.round(w?.current?.temperature_2m ?? 26);
      const code = Number(w?.current?.weather_code ?? 0);
      const { label, isRain } = describeWmoCode(code);

      if (isRain) {
        weatherNote = `${label} (${temp}°C) in ${city} — hot chai & snacks weather!`;
        chips.unshift(`Rainy-day hot comfort food in ${city} under ₹${budget}`);
      } else if (temp >= 33) {
        weatherNote = `Warm (${temp}°C) in ${city} — cool bowls & desserts recommended`;
        chips.unshift(`Light, refreshing ${diet} meal in ${city} under ₹${budget}`);
      } else if (temp <= 20) {
        weatherNote = `Cool ${label.toLowerCase()} (${temp}°C) in ${city} — warm spicy comfort food!`;
        chips.unshift(`Hot & spicy ${diet} comfort food in ${city} under ₹${budget}`);
      } else {
        weatherNote = `${label} ${temp}°C in ${city}`;
      }
    }
  } catch {
    // Weather is best-effort; fallback cleanly
  }

  return NextResponse.json({
    city,
    meal_slot: mealSlot,
    greeting,
    weather_note: weatherNote,
    suggestions: chips.slice(0, 4),
  });
}
