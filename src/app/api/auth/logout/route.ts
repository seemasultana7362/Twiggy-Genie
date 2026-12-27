import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase";
import { handleApiError } from "@/lib/api-utils";

export async function POST() {
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
