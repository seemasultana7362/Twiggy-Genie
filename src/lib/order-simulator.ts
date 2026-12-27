import { getSupabaseAdmin } from "./supabase";
import { GuardrailError } from "./guardrails";
import { ORDER_LIFECYCLE, type OrderEvent, type OrderRecord, type OrderStatus } from "./types";

const STAGE_MESSAGES: Record<OrderStatus, string> = {
  PLACED: "Order placed and sent to the restaurant.",
  ACCEPTED: "Restaurant has accepted your order.",
  PREPARING: "Chef is freshly preparing your meal.",
  OUT_FOR_DELIVERY: "Delivery partner has picked up your order and is on the way.",
  DELIVERED: "Order delivered! Enjoy your meal.",
  CANCELLED: "Order has been cancelled.",
};

export function getStageSeconds(): number {
  const parsed = Number(process.env.ORDER_STAGE_SECONDS ?? 15);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 15;
}

/**
 * Pure helper computing the expected order status based on elapsed time since placed_at.
 */
export function computeSimulatedStatus(
  currentStatus: OrderStatus,
  placedAtIso: string,
  now: Date = new Date(),
  stageSeconds: number = getStageSeconds()
): OrderStatus {
  if (currentStatus === "CANCELLED" || currentStatus === "DELIVERED") {
    return currentStatus;
  }

  const placedMs = new Date(placedAtIso).getTime();
  if (!Number.isFinite(placedMs)) return currentStatus;

  const elapsedSec = Math.max(0, (now.getTime() - placedMs) / 1000);
  const targetIndex = Math.min(
    ORDER_LIFECYCLE.length - 1,
    Math.floor(elapsedSec / stageSeconds)
  );
  const currentIndex = ORDER_LIFECYCLE.indexOf(currentStatus);
  const finalIndex = Math.max(currentIndex, targetIndex);
  return ORDER_LIFECYCLE[finalIndex];
}

/**
 * Lazily advances an order's status in the DB based on elapsed time and records
 * any newly reached stage transitions in order_events.
 */
export async function syncOrderStatus(
  orderId: string,
  userId: string
): Promise<OrderRecord> {
  const admin = getSupabaseAdmin();

  const { data: order, error } = await admin
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !order) {
    throw new GuardrailError("ORDER_NOT_FOUND", `Order ${orderId} not found.`, {
      order_id: orderId,
    }, 404);
  }

  const typedOrder = order as OrderRecord;
  const targetStatus = computeSimulatedStatus(typedOrder.status, typedOrder.placed_at);

  if (targetStatus !== typedOrder.status) {
    const startIdx = ORDER_LIFECYCLE.indexOf(typedOrder.status);
    const endIdx = ORDER_LIFECYCLE.indexOf(targetStatus);

    if (startIdx >= 0 && endIdx > startIdx) {
      const stageSeconds = getStageSeconds();
      const placedMs = new Date(typedOrder.placed_at).getTime();

      const newEvents = [];
      for (let i = startIdx + 1; i <= endIdx; i++) {
        const status = ORDER_LIFECYCLE[i];
        const eventTime = new Date(placedMs + i * stageSeconds * 1000).toISOString();
        newEvents.push({
          order_id: typedOrder.id,
          status,
          message: STAGE_MESSAGES[status],
          created_at: eventTime,
        });
      }

      if (newEvents.length > 0) {
        await admin.from("order_events").insert(newEvents);
      }

      const nowIso = new Date().toISOString();
      await admin
        .from("orders")
        .update({ status: targetStatus, updated_at: nowIso })
        .eq("id", typedOrder.id)
        .eq("user_id", userId);

      typedOrder.status = targetStatus;
      typedOrder.updated_at = nowIso;
    }
  }

  const { data: events } = await admin
    .from("order_events")
    .select("*")
    .eq("order_id", typedOrder.id)
    .order("created_at", { ascending: true });

  return {
    ...typedOrder,
    events: (events ?? []) as OrderEvent[],
  };
}

export function canCancelOrder(status: OrderStatus): boolean {
  return status === "PLACED" || status === "ACCEPTED";
}

export async function cancelOrderRecord(
  orderId: string,
  userId: string,
  reason = "Cancelled by user"
): Promise<OrderRecord> {
  // First sync status lazily so we check the true current stage
  const current = await syncOrderStatus(orderId, userId);

  if (current.status === "CANCELLED") {
    return current;
  }

  if (!canCancelOrder(current.status)) {
    throw new GuardrailError(
      "CANNOT_CANCEL_ORDER",
      `Cannot cancel order in ${current.status} state. Orders can only be cancelled while PLACED or ACCEPTED.`,
      {
        order_id: orderId,
        current_status: current.status,
      },
      409
    );
  }

  const admin = getSupabaseAdmin();
  const nowIso = new Date().toISOString();

  await admin
    .from("orders")
    .update({ status: "CANCELLED", updated_at: nowIso })
    .eq("id", orderId)
    .eq("user_id", userId);

  await admin.from("order_events").insert({
    order_id: orderId,
    status: "CANCELLED",
    message: reason || STAGE_MESSAGES.CANCELLED,
    created_at: nowIso,
  });

  return syncOrderStatus(orderId, userId);
}
