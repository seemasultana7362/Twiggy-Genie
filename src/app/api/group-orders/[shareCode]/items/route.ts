import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addGroupOrderItem } from "@/lib/commerce";
import { handleApiError } from "@/lib/api-utils";

const addGroupItemSchema = z.object({
  participant_name: z.string().min(1).max(60),
  diet_type: z.enum(["veg", "jain", "eggetarian", "nonveg"]).default("veg"),
  allergens: z.array(z.string()).default([]),
  menu_item_id: z.string().min(1),
  quantity: z.number().int().min(1).max(10).default(1),
  notes: z.string().max(200).optional().default(""),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ shareCode: string }> }
) {
  try {
    const { shareCode } = await context.params;
    const body = await req.json();
    const parsed = addGroupItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "INVALID_REQUEST", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const group = await addGroupOrderItem(shareCode, parsed.data);
    return NextResponse.json({ group }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
