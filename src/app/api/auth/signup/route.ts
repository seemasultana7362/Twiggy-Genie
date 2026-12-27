import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient, getSupabaseAdmin } from "@/lib/supabase";
import { getCityCenter } from "@/lib/eta";
import { normalizeAllergens } from "@/lib/guardrails";
import { handleApiError } from "@/lib/api-utils";

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  full_name: z.string().optional().default(""),
  city: z.string().optional().default("Bengaluru"),
  address: z.string().optional().default(""),
  diet_type: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional().default("veg"),
  allergens: z.array(z.string()).optional().default([]),
  default_budget: z.number().positive().nullable().optional(),
  spice_preference: z
    .enum(["mild", "medium", "spicy", "extra_spicy"])
    .optional()
    .default("medium"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "INVALID_REQUEST", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const admin = getSupabaseAdmin();

    // Create confirmed user via admin so users can immediately log in during demos
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.full_name },
    });

    if (createErr || !created.user) {
      return NextResponse.json(
        { error: "SIGNUP_FAILED", message: createErr?.message ?? "Signup failed" },
        { status: 400 }
      );
    }

    const center = getCityCenter(data.city);
    await admin.from("profiles").upsert(
      {
        user_id: created.user.id,
        full_name: data.full_name,
        city: data.city,
        address: data.address || `${data.city}, India`,
        lat: center.lat,
        lng: center.lng,
        diet_type: data.diet_type,
        allergens: normalizeAllergens(data.allergens),
        default_budget: data.default_budget ?? null,
        spice_preference: data.spice_preference,
        is_eval_user: false,
      },
      { onConflict: "user_id" }
    );

    // Sign in immediately to set session cookies
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signInWithPassword({
      email: data.email,
      password: data.password,
    });

    return NextResponse.json(
      { user_id: created.user.id, email: created.user.email },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
