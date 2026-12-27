import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthenticatedUser } from "@/lib/auth";
import { addToCart } from "@/lib/commerce";
import { handleApiError, unauthorizedResponse } from "@/lib/api-utils";

const addItemSchema = z.object({
  menu_item_id: z.string().min(1),
  quantity: z.number().int().min(1).max(20).optional().default(1),
  notes: z.string().max(200).optional().default(""),
  replace_cart: z.boolean().optional().default(false),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveAuthenticatedUser(req);
    if (!auth) return unauthorizedResponse();

    const body = await req.json();
    const parsed = addItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "INVALID_REQUEST", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const cart = await addToCart(auth.userId, parsed.data);
    return NextResponse.json({ cart });
  } catch (err) {
    return handleApiError(err);
  }
}
