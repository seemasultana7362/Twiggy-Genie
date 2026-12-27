import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { mintApiToken } from "@/lib/auth";
import { getCityCenter } from "@/lib/eta";
import { normalizeAllergens } from "@/lib/guardrails";
import { handleApiError } from "@/lib/api-utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const evalTokenSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).default("veg"),
  allergens: z.array(z.string()).default([]),
  city: z.string().min(1).default("Bengaluru"),
  budget: z.number().positive().nullable().optional(),
  address: z.string().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  spice_preference: z
    .enum(["mild", "medium", "spicy", "extra_spicy"])
    .default("medium"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = evalTokenSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "INVALID_REQUEST",
          message: "Invalid eval token payload",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const admin = getSupabaseAdmin();
    const suffix = crypto.randomBytes(8).toString("hex");
    const email = `eval-${suffix}@eval.twiggy-genie.local`;
    const password = crypto.randomBytes(20).toString("hex");

    const { data: createdUser, error: userErr } =
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { is_eval_user: true, full_name: `Eval User ${suffix}` },
      });

    if (userErr || !createdUser?.user) {
      throw new Error(`Failed to create eval user: ${userErr?.message}`);
    }

    const userId = createdUser.user.id;
    const cityCenter = getCityCenter(input.city);
    const normalizedAllergens = normalizeAllergens(input.allergens);

    const profileRow = {
      user_id: userId,
      full_name: `Eval User (${input.city})`,
      city: input.city,
      address: input.address || `MG Road, ${input.city}`,
      lat: input.lat ?? cityCenter.lat,
      lng: input.lng ?? cityCenter.lng,
      diet_type: input.diet,
      allergens: normalizedAllergens,
      default_budget: input.budget ?? null,
      spice_preference: input.spice_preference,
      learned_preferences: {},
      is_eval_user: true,
    };

    const { data: profile, error: profErr } = await admin
      .from("profiles")
      .upsert(profileRow, { onConflict: "user_id" })
      .select("*")
      .single();

    if (profErr || !profile) {
      throw new Error(`Failed to create eval profile: ${profErr?.message}`);
    }

    const minted = await mintApiToken(userId, `eval-${suffix}`);

    return NextResponse.json(
      {
        token: minted.token,
        user_id: userId,
        profile,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
