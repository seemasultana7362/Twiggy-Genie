import { NextRequest, NextResponse } from "next/server";
import { getGroupOrderByCode } from "@/lib/commerce";
import { handleApiError } from "@/lib/api-utils";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ shareCode: string }> }
) {
  try {
    const { shareCode } = await context.params;
    const group = await getGroupOrderByCode(shareCode);
    if (!group) {
      return NextResponse.json(
        { error: "GROUP_NOT_FOUND", message: "Group order not found." },
        { status: 404 }
      );
    }
    return NextResponse.json({ group });
  } catch (err) {
    return handleApiError(err);
  }
}
