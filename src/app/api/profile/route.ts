import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthenticatedUser } from "@/lib/auth";
import { updateProfile } from "@/lib/commerce";
import { handleApiError, unauthorizedResponse } from "@/lib/api-utils";

const patchProfileSchema = z.object({
  full_name: z.string().optional(),
  city: z.string().min(1).optional(),
  address: z.string().optional(),
  lat: z.number().nullable().optional(),
  lng: z.number().nullable().optional(),
  diet_type: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
  allergens: z.array(z.string()).optional(),
  default_budget: z.number().positive().nullable().optional(),
  spice_preference: z.enum(["mild", "medium", "spicy", "extra_spicy"]).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await resolveAuthenticatedUser(req);
    if (!auth) return unauthorizedResponse();
    return NextResponse.json({ profile: auth.profile });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await resolveAuthenticatedUser(req);
    if (!auth) return unauthorizedResponse();

    const body = await req.json();
    const parsed = patchProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "INVALID_REQUEST", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const updated = await updateProfile(auth.userId, parsed.data);
    return NextResponse.json({ profile: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
