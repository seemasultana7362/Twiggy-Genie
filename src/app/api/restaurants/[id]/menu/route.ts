import { NextRequest, NextResponse } from "next/server";
import { resolveAuthenticatedUser } from "@/lib/auth";
import { getMenu } from "@/lib/commerce";
import { getSupabaseAdmin } from "@/lib/supabase";
import { handleApiError } from "@/lib/api-utils";
import { isRestaurantOpen, wrapUntrustedCatalogData } from "@/lib/guardrails";
import type { DietType, Restaurant, SpiceLevel } from "@/lib/types";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const sp = req.nextUrl.searchParams;
    const auth = await resolveAuthenticatedUser(req);

    const query = sp.get("query") || sp.get("q") || undefined;
    const diet = (sp.get("diet") as DietType) || undefined;
    const maxPrice = sp.get("max_price") ? Number(sp.get("max_price")) : undefined;
    const spiceLevel = (sp.get("spice_level") as SpiceLevel) || undefined;
    const includeIncompatible = sp.get("include_incompatible") === "true";

    if (auth) {
      const result = await getMenu(auth.userId, {
        restaurant_id: id,
        query,
        diet,
        max_price: maxPrice,
        spice_level: spiceLevel,
        include_incompatible: includeIncompatible,
      });
      return NextResponse.json(result);
    }

    // Public read for browsing
    const admin = getSupabaseAdmin();
    const { data: restaurant } = await admin
      .from("restaurants")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!restaurant) {
      return NextResponse.json(
        { error: "RESTAURANT_NOT_FOUND", message: `Restaurant ${id} not found.` },
        { status: 404 }
      );
    }

    const { data: items } = await admin
      .from("menu_items")
      .select("*")
      .eq("restaurant_id", id)
      .eq("is_available", true)
      .order("rating", { ascending: false });

    const r = restaurant as Restaurant;
    return NextResponse.json({
      restaurant: {
        ...r,
        description: wrapUntrustedCatalogData(r.description),
        is_open_now: isRestaurantOpen(r),
      },
      items: items ?? [],
    });
  } catch (err) {
    return handleApiError(err);
  }
}
