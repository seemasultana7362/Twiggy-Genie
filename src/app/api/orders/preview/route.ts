import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthenticatedUser } from "@/lib/auth";
import { previewOrder } from "@/lib/commerce";
import { handleApiError, unauthorizedResponse } from "@/lib/api-utils";

const previewSchema = z.object({
  delivery_address: z.string().optional(),
  max_budget: z.number().positive().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveAuthenticatedUser(req);
    if (!auth) return unauthorizedResponse();

    const body = await req.json().catch(() => ({}));
    const parsed = previewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "INVALID_REQUEST", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const preview = await previewOrder(auth.userId, parsed.data);
    return NextResponse.json({ preview });
  } catch (err) {
    return handleApiError(err);
  }
}
