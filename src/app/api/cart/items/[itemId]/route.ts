import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthenticatedUser } from "@/lib/auth";
import { updateCartItem } from "@/lib/commerce";
import { handleApiError, unauthorizedResponse } from "@/lib/api-utils";

const patchItemSchema = z.object({
  quantity: z.number().int().min(0).max(20),
  notes: z.string().max(200).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ itemId: string }> }
) {
  try {
    const auth = await resolveAuthenticatedUser(req);
    if (!auth) return unauthorizedResponse();

    const { itemId } = await context.params;
    const body = await req.json();
    const parsed = patchItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "INVALID_REQUEST", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const cart = await updateCartItem(
      auth.userId,
      itemId,
      parsed.data.quantity,
      parsed.data.notes
    );
    return NextResponse.json({ cart });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ itemId: string }> }
) {
  try {
    const auth = await resolveAuthenticatedUser(req);
    if (!auth) return unauthorizedResponse();

    const { itemId } = await context.params;
    const cart = await updateCartItem(auth.userId, itemId, 0);
    return NextResponse.json({ cart });
  } catch (err) {
    return handleApiError(err);
  }
}
