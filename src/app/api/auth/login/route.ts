import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase";
import { getOrCreateProfile } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

const loginSchema = z.object({
  email: z.string().email(),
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

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (error || !data.user) {
      return NextResponse.json(
        { error: "LOGIN_FAILED", message: error?.message ?? "Invalid credentials" },
        { status: 401 }
      );
    }

    const profile = await getOrCreateProfile(data.user.id);
    return NextResponse.json({ user_id: data.user.id, email: data.user.email, profile });
  } catch (err) {
    return handleApiError(err);
  }
}
