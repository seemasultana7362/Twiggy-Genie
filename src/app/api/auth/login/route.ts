import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase";
import { getOrCreateProfile } from "@/lib/auth";
import { phoneToAuthEmail } from "@/lib/otp";
import { handleApiError } from "@/lib/api-utils";

const loginSchema = z.object({
  identifier: z.string().min(4).optional(),
  email: z.string().optional(),
  phone: z.string().optional(),
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "INVALID_REQUEST", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const raw = (parsed.data.identifier || parsed.data.email || parsed.data.phone || "").trim();
    if (!raw) {
      return NextResponse.json(
        { error: "INVALID_REQUEST", message: "Enter your email or phone number." },
        { status: 400 }
      );
    }

    const isEmail = raw.includes("@");
    const authEmail = isEmail ? raw.toLowerCase() : phoneToAuthEmail(raw);

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: authEmail,
      password: parsed.data.password,
    });

    if (error || !data.user) {
      return NextResponse.json(
        { error: "LOGIN_FAILED", message: "Invalid email/phone or password." },
        { status: 401 }
      );
    }

    const profile = await getOrCreateProfile(data.user.id);
    return NextResponse.json({ user_id: data.user.id, email: data.user.email, profile });
  } catch (err) {
    return handleApiError(err);
  }
}
