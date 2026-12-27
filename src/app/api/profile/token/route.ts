import { NextRequest, NextResponse } from "next/server";
import { resolveAuthenticatedUser, mintApiToken } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { handleApiError, unauthorizedResponse } from "@/lib/api-utils";

export async function GET(req: NextRequest) {
  try {
    const auth = await resolveAuthenticatedUser(req);
    if (!auth) return unauthorizedResponse();

    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("api_tokens")
      .select("id, label, last_used_at, revoked_at, created_at")
      .eq("user_id", auth.userId)
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);
    return NextResponse.json({ tokens: data ?? [] });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveAuthenticatedUser(req);
    if (!auth) return unauthorizedResponse();

    const body = await req.json().catch(() => ({}));
    const label =
      typeof body?.label === "string" && body.label.trim()
        ? body.label.trim().slice(0, 60)
        : "MCP Client Token";

    const minted = await mintApiToken(auth.userId, label);
    return NextResponse.json(minted, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
