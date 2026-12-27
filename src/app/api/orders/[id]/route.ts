import { NextRequest, NextResponse } from "next/server";
import { resolveAuthenticatedUser } from "@/lib/auth";
import { trackOrder } from "@/lib/commerce";
import { handleApiError, unauthorizedResponse } from "@/lib/api-utils";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await resolveAuthenticatedUser(req);
    if (!auth) return unauthorizedResponse();

    const { id } = await context.params;
    const order = await trackOrder(auth.userId, id);
    return NextResponse.json({ order });
  } catch (err) {
    return handleApiError(err);
  }
}
