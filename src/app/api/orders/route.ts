import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthenticatedUser } from "@/lib/auth";
import { listOrders, placeOrder } from "@/lib/commerce";
import { handleApiError, unauthorizedResponse } from "@/lib/api-utils";

const placeOrderSchema = z.object({
  confirmation_id: z.string().min(1),
  delivery_address: z.string().optional(),
  high_value_confirmed: z.boolean().optional().default(false),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await resolveAuthenticatedUser(req);
    if (!auth) return unauthorizedResponse();

    const orders = await listOrders(auth.userId);
    return NextResponse.json({ orders });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveAuthenticatedUser(req);
    if (!auth) return unauthorizedResponse();

    const body = await req.json();
    const parsed = placeOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "INVALID_REQUEST", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const order = await placeOrder(auth.userId, parsed.data);
    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
