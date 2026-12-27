import { NextRequest, NextResponse } from "next/server";
import { resolveAuthenticatedUser } from "@/lib/auth";
import { cancelOrder } from "@/lib/commerce";
import { handleApiError, unauthorizedResponse } from "@/lib/api-utils";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await resolveAuthenticatedUser(req);
    if (!auth) return unauthorizedResponse();

    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const reason =
      typeof body?.reason === "string" && body.reason.trim()
        ? body.reason.trim()
        : "Cancelled by user";

    const order = await cancelOrder(auth.userId, id, reason);
    return NextResponse.json({ order });
  } catch (err) {
    return handleApiError(err);
  }
}
