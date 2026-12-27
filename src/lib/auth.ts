import crypto from "crypto";
import { NextRequest } from "next/server";
import { createSupabaseServerClient, getSupabaseAdmin } from "./supabase";
import type { Profile } from "./types";

export interface AuthenticatedContext {
  userId: string;
  authMethod: "bearer" | "session";
  profile: Profile;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateRawToken(): string {
  return `tg_${crypto.randomBytes(32).toString("hex")}`;
}

export async function getOrCreateProfile(
  userId: string,
  defaults?: Partial<Profile>
): Promise<Profile> {
  const admin = getSupabaseAdmin();
  const { data: existing } = await admin
    .from("profiles")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (existing) {
    return existing as Profile;
  }

  const newProfile = {
    user_id: userId,
    full_name: defaults?.full_name ?? "",
    city: defaults?.city ?? "Bengaluru",
    address: defaults?.address ?? "",
    lat: defaults?.lat ?? null,
    lng: defaults?.lng ?? null,
    diet_type: defaults?.diet_type ?? "veg",
    allergens: defaults?.allergens ?? [],
    default_budget: defaults?.default_budget ?? null,
    spice_preference: defaults?.spice_preference ?? "medium",
    learned_preferences: defaults?.learned_preferences ?? {},
    is_eval_user: defaults?.is_eval_user ?? false,
  };

  const { data: inserted, error } = await admin
    .from("profiles")
    .upsert(newProfile, { onConflict: "user_id" })
    .select("*")
    .single();

  if (error || !inserted) {
    throw new Error(`Failed to initialize user profile: ${error?.message}`);
  }

  return inserted as Profile;
}

export async function mintApiToken(
  userId: string,
  label = "default"
): Promise<{ token: string; id: string; label: string; created_at: string }> {
  const admin = getSupabaseAdmin();
  const rawToken = generateRawToken();
  const tokenHash = hashToken(rawToken);

  const { data, error } = await admin
    .from("api_tokens")
    .insert({
      user_id: userId,
      token_hash: tokenHash,
      label,
    })
    .select("id, label, created_at")
    .single();

  if (error || !data) {
    throw new Error(`Failed to mint API token: ${error?.message}`);
  }

  return {
    token: rawToken,
    id: data.id,
    label: data.label,
    created_at: data.created_at,
  };
}

/**
 * Resolves the authenticated user from either:
 * 1) Authorization: Bearer <token> (SHA-256 lookup in public.api_tokens)
 * 2) Supabase Auth session cookies
 *
 * NEVER falls back to a default/anonymous user.
 */
export async function resolveAuthenticatedUser(
  req?: Request | NextRequest
): Promise<AuthenticatedContext | null> {
  const authHeader = req?.headers?.get("authorization") ?? "";

  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const rawToken = authHeader.slice(7).trim();
    if (!rawToken) return null;

    const admin = getSupabaseAdmin();
    const tokenHash = hashToken(rawToken);
    const { data: tokenRow, error } = await admin
      .from("api_tokens")
      .select("id, user_id, revoked_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (error || !tokenRow || tokenRow.revoked_at) {
      return null;
    }

    // Best-effort last_used_at update (non-blocking)
    void admin
      .from("api_tokens")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", tokenRow.id);

    const profile = await getOrCreateProfile(tokenRow.user_id);
    return {
      userId: tokenRow.user_id,
      authMethod: "bearer",
      profile,
    };
  }

  // Fallback to Supabase Auth session cookie
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return null;

    const profile = await getOrCreateProfile(user.id, {
      full_name: (user.user_metadata?.full_name as string) ?? "",
    });
    return {
      userId: user.id,
      authMethod: "session",
      profile,
    };
  } catch {
    return null;
  }
}
