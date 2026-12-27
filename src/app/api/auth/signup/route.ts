import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient, getSupabaseAdmin } from "@/lib/supabase";
import { getCityCenter } from "@/lib/eta";
import { normalizeAllergens } from "@/lib/guardrails";
import { normalizePhone, phoneToAuthEmail, verifyProofToken } from "@/lib/otp";
import { handleApiError } from "@/lib/api-utils";

const signupSchema = z.object({
  contact_type: z.enum(["email", "phone"]).optional().default("email"),
  email: z.string().email().optional(),
  phone: z.string().min(10).optional(),
  verification_token: z.string().optional(),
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
    const isPhone = data.contact_type === "phone" || (!data.email && Boolean(data.phone));
    const contactValue = isPhone ? data.phone : data.email;

    if (!contactValue) {
      return NextResponse.json(
        { error: "INVALID_REQUEST", message: "Email or phone number is required." },
        { status: 400 }
      );
    }

    if (
      data.verification_token &&
      !verifyProofToken(
        data.verification_token,
        isPhone ? "phone" : "email",
        contactValue
      )
    ) {
      return NextResponse.json(
        { error: "OTP_REQUIRED", message: "Please verify your OTP before signing up." },
        { status: 400 }
      );
    }

    const authEmail = isPhone
      ? phoneToAuthEmail(contactValue)
      : contactValue.trim().toLowerCase();
    const normalizedPhone = isPhone ? normalizePhone(contactValue) : undefined;

    const admin = getSupabaseAdmin();

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: authEmail,
      password: data.password,
      email_confirm: true,
      user_metadata: {
        full_name: data.full_name,
        phone: normalizedPhone,
        auth_method: isPhone ? "phone" : "email",
      },
    });

    if (createErr || !created.user) {
      return NextResponse.json(
        {
          error: "SIGNUP_FAILED",
          message: createErr?.message ?? "Account already exists or signup failed.",
        },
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

    const supabase = await createSupabaseServerClient();
    await supabase.auth.signInWithPassword({
      email: authEmail,
      password: data.password,
    });

    return NextResponse.json(
      {
        user_id: created.user.id,
        email: isPhone ? undefined : authEmail,
        phone: normalizedPhone,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
