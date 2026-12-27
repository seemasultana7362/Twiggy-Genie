import { NextRequest, NextResponse } from "next/server";
import { resolveAuthenticatedUser } from "@/lib/auth";
import { clearCart, viewCart } from "@/lib/commerce";
import { handleApiError, unauthorizedResponse } from "@/lib/api-utils";

export async function GET(req: NextRequest) {
  try {
    const auth = await resolveAuthenticatedUser(req);
    if (!auth) return unauthorizedResponse();
    const cart = await viewCart(auth.userId);
    return NextResponse.json({ cart });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await resolveAuthenticatedUser(req);
    if (!auth) return unauthorizedResponse();
    const cart = await clearCart(auth.userId);
    return NextResponse.json({ cart });
  } catch (err) {
    return handleApiError(err);
  }
}
