import { NextRequest, NextResponse } from "next/server";
import { resolveAuthenticatedUser } from "@/lib/auth";
import { searchRestaurants } from "@/lib/commerce";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isRestaurantOpen, wrapUntrustedCatalogData } from "@/lib/guardrails";
import { calculateEtaMinutes } from "@/lib/eta";
import { handleApiError } from "@/lib/api-utils";
import type { DietType, Restaurant } from "@/lib/types";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const auth = await resolveAuthenticatedUser(req);

    const city = sp.get("city") || auth?.profile.city || "Bengaluru";
    const cuisine = sp.get("cuisine") || undefined;
    const query = sp.get("query") || sp.get("q") || undefined;
    const openOnly = sp.get("open_only") !== "false";
    const maxPriceBand = sp.get("max_price_band")
      ? Number(sp.get("max_price_band"))
      : undefined;
    const minRating = sp.get("min_rating")
      ? Number(sp.get("min_rating"))
      : undefined;
    const diet = (sp.get("diet") as DietType) || undefined;
    const limit = sp.get("limit") ? Number(sp.get("limit")) : 20;

    if (auth) {
      const result = await searchRestaurants(auth.userId, {
        city,
        cuisine,
        query,
        open_only: openOnly,
        max_price_band: maxPriceBand,
        min_rating: minRating,
        diet,
        limit,
      });
      return NextResponse.json(result);
    }

    // Public catalog browse for /restaurants page before sign-in
    const admin = getSupabaseAdmin();
    let q = admin
      .from("restaurants")
      .select("*")
      .ilike("city", city)
      .order("rating", { ascending: false });

    if (maxPriceBand) q = q.lte("price_band", maxPriceBand);
    if (minRating) q = q.gte("rating", minRating);
    const { data, error } = await q;
    if (error) throw new Error(error.message);

    let list = (data ?? []) as Restaurant[];
    if (cuisine) {
      const c = cuisine.toLowerCase();
      list = list.filter((r) => r.cuisines.some((x) => x.toLowerCase().includes(c)));
    }
    if (query) {
      const kw = query.toLowerCase();
      list = list.filter(
        (r) =>
          r.name.toLowerCase().includes(kw) ||
          r.cuisines.some((x) => x.toLowerCase().includes(kw))
      );
    }

    const enriched = list.map((r) => ({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisines: r.cuisines,
      description: wrapUntrustedCatalogData(r.description),
      rating: Number(r.rating),
      price_band: r.price_band,
      open_hours: r.open_hours,
      is_open_now: isRestaurantOpen(r),
      delivery_fee: r.delivery_fee,
      avg_prep_mins: r.avg_prep_mins,
      eta_mins: calculateEtaMinutes({
        prepMins: r.avg_prep_mins,
        restaurantLat: r.lat,
        restaurantLng: r.lng,
        city: r.city,
      }),
    }));

    const filtered = openOnly ? enriched.filter((r) => r.is_open_now) : enriched;
    return NextResponse.json({
      city,
      total_matches: filtered.length,
      restaurants: filtered.slice(0, limit),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
