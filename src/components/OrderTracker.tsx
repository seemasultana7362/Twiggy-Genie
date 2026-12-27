"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChefHat,
  Clock,
  PackageCheck,
  Truck,
  XCircle,
  Ban,
} from "lucide-react";
import { ORDER_LIFECYCLE, type OrderRecord, type OrderStatus } from "@/lib/types";

interface OrderTrackerProps {
  order: OrderRecord;
  onStatusChange?: (updated: OrderRecord, previousStatus: OrderStatus) => void;
}

const STAGE_META: Record<
  OrderStatus,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  PLACED: { label: "Placed", icon: Clock },
  ACCEPTED: { label: "Accepted", icon: CheckCircle2 },
  PREPARING: { label: "Preparing", icon: ChefHat },
  OUT_FOR_DELIVERY: { label: "On the way", icon: Truck },
  DELIVERED: { label: "Delivered", icon: PackageCheck },
  CANCELLED: { label: "Cancelled", icon: XCircle },
};

export function OrderTracker({ order: initialOrder, onStatusChange }: OrderTrackerProps) {
  const [order, setOrder] = useState<OrderRecord>(initialOrder);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  useEffect(() => {
    setOrder(initialOrder);
  }, [initialOrder]);

  useEffect(() => {
    if (order.status === "DELIVERED" || order.status === "CANCELLED") {
      return;
    }

    const es = new EventSource(`/api/orders/${order.id}/stream`);
    let lastStatus: OrderStatus = order.status;

    es.addEventListener("status", (evt) => {
      try {
        const data = JSON.parse((evt as MessageEvent).data);
        const nextStatus = data.status as OrderStatus;
        setOrder((prev) => {
          const updated: OrderRecord = {
            ...prev,
            status: nextStatus,
            events: data.events ?? prev.events,
            updated_at: data.updated_at ?? prev.updated_at,
          };
          if (nextStatus !== lastStatus) {
            const prevStatus = lastStatus;
            lastStatus = nextStatus;
            onStatusChange?.(updated, prevStatus);
          }
          return updated;
        });
      } catch {
        // ignore parse errors
      }
    });

    es.addEventListener("done", () => {
      es.close();
    });

    es.onerror = () => {
      es.close();
    };

    return () => {
      es.close();
    };
  }, [order.id, order.status, onStatusChange]);

  async function handleCancel() {
    setCancelling(true);
    setCancelError(null);
    try {
      const resp = await fetch(`/api/orders/${order.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Cancelled from Order Tracker" }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setCancelError(data.message || "Could not cancel order.");
      } else if (data.order) {
        const prevStatus = order.status;
        setOrder(data.order);
        onStatusChange?.(data.order, prevStatus);
      }
    } catch {
      setCancelError("Network error while cancelling.");
    } finally {
      setCancelling(false);
    }
  }

  const isCancelled = order.status === "CANCELLED";
  const canCancel = order.status === "PLACED" || order.status === "ACCEPTED";
  const currentIdx = ORDER_LIFECYCLE.indexOf(order.status);

  return (
    <div
      aria-live="polite"
      className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-orange-600">
            Live Order Tracker
          </p>
          <h4 className="text-sm font-semibold text-zinc-900">
            {order.restaurant_name}
          </h4>
          <p className="text-xs text-zinc-500">
            ₹{order.total} • ETA ~{order.eta_mins} mins • #{order.id.slice(0, 8)}
          </p>
        </div>

        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            isCancelled
              ? "bg-rose-100 text-rose-700"
              : order.status === "DELIVERED"
              ? "bg-emerald-100 text-emerald-700"
              : "bg-orange-100 text-orange-700"
          }`}
        >
          {order.status.replace(/_/g, " ")}
        </span>
      </div>

      {!isCancelled ? (
        <ol className="grid grid-cols-5 gap-1 pt-1">
          {ORDER_LIFECYCLE.map((stage, idx) => {
            const done = idx <= currentIdx;
            const active = idx === currentIdx;
            const Icon = STAGE_META[stage].icon;
            return (
              <li key={stage} className="flex flex-col items-center text-center">
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-full border text-xs transition-colors ${
                    done
                      ? "border-orange-600 bg-orange-600 text-white"
                      : "border-zinc-200 bg-zinc-50 text-zinc-400"
                  } ${active ? "ring-2 ring-orange-200" : ""}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <span
                  className={`mt-1 text-[10px] leading-tight ${
                    done ? "font-semibold text-zinc-800" : "text-zinc-400"
                  }`}
                >
                  {STAGE_META[stage].label}
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
          <XCircle className="h-4 w-4 shrink-0" />
          <span>This order was cancelled.</span>
        </div>
      )}

      {canCancel && (
        <div className="pt-1">
          <button
            type="button"
            disabled={cancelling}
            onClick={handleCancel}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
          >
            <Ban className="h-3.5 w-3.5" />
            {cancelling ? "Cancelling..." : "Cancel Order"}
          </button>
          {cancelError && (
            <p className="mt-1 text-xs text-rose-600">{cancelError}</p>
          )}
        </div>
      )}
    </div>
  );
}
