"use client";

import { useState } from "react";
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  ShieldAlert,
  Clock,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import type { CartView, OrderPreview, OrderRecord, OrderStatus } from "@/lib/types";
import { OrderTracker } from "./OrderTracker";

interface CartPanelProps {
  cart: CartView | null;
  orders: OrderRecord[];
  onRefresh: () => void;
  onOrderPlaced?: (order: OrderRecord) => void;
  onOrderStatusChange?: (order: OrderRecord, prevStatus: OrderStatus) => void;
}

export function CartPanel({
  cart,
  orders,
  onRefresh,
  onOrderPlaced,
  onOrderStatusChange,
}: CartPanelProps) {
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [highValueChecked, setHighValueChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function updateQty(cartItemId: string, nextQty: number) {
    setBusy(true);
    setErrorMsg(null);
    setPreview(null);
    try {
      const resp = await fetch(`/api/cart/items/${cartItemId}`, {
        method: nextQty <= 0 ? "DELETE" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: nextQty > 0 ? JSON.stringify({ quantity: nextQty }) : undefined,
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.message || "Could not update cart.");
      }
      onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleClear() {
    setBusy(true);
    setPreview(null);
    setErrorMsg(null);
    try {
      await fetch("/api/cart", { method: "DELETE" });
      onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handlePreview() {
    setBusy(true);
    setErrorMsg(null);
    setHighValueChecked(false);
    try {
      const resp = await fetch("/api/orders/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.message || "Preview failed.");
      } else {
        setPreview(data.preview);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handlePlaceOrder() {
    if (!preview) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const resp = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmation_id: preview.confirmation_id,
          high_value_confirmed: highValueChecked,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.message || "Could not place order.");
      } else if (data.order) {
        setPreview(null);
        setHighValueChecked(false);
        onOrderPlaced?.(data.order);
        onRefresh();
      }
    } finally {
      setBusy(false);
    }
  }

  const budgetPct =
    cart?.budget && cart.budget > 0
      ? Math.min(100, Math.round((cart.total / cart.budget) * 100))
      : null;

  return (
    <aside className="flex flex-col gap-4">
      {/* Live Cart Card */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-4 w-4 text-orange-600" />
            <h2 className="text-sm font-semibold text-zinc-900">Your Cart</h2>
          </div>
          {cart && cart.items.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              disabled={busy}
              className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-rose-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>

        {!cart || cart.items.length === 0 ? (
          <div className="py-8 text-center">
            <ShoppingBag className="mx-auto h-8 w-8 text-zinc-300" />
            <p className="mt-2 text-xs text-zinc-500">
              Your cart is empty. Ask Genie to recommend dishes or browse restaurants!
            </p>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {cart.restaurant && (
              <div className="flex items-center justify-between rounded-lg bg-orange-50/70 px-3 py-2">
                <div>
                  <p className="text-xs font-semibold text-zinc-900">
                    {cart.restaurant.name}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    {cart.restaurant.city} • {cart.restaurant.open_hours}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-orange-700">
                  <Clock className="h-3.5 w-3.5" />
                  {cart.eta_mins}m
                </span>
              </div>
            )}

            <ul className="divide-y divide-zinc-100">
              {cart.items.map((item) => (
                <li key={item.id} className="flex items-center justify-between py-2.5 gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-zinc-900">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      ₹{item.price} × {item.quantity} = ₹{item.line_total}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => updateQty(item.id, item.quantity - 1)}
                      aria-label={`Decrease quantity of ${item.name}`}
                      className="flex h-6 w-6 items-center justify-center rounded border border-zinc-200 text-zinc-600 hover:bg-zinc-100"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-5 text-center text-xs font-semibold">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => updateQty(item.id, item.quantity + 1)}
                      aria-label={`Increase quantity of ${item.name}`}
                      className="flex h-6 w-6 items-center justify-center rounded border border-zinc-200 text-zinc-600 hover:bg-zinc-100"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            {/* Budget bar */}
            {budgetPct !== null && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-500">Budget usage</span>
                  <span
                    className={
                      cart.within_budget
                        ? "font-medium text-emerald-700"
                        : "font-semibold text-rose-600"
                    }
                  >
                    ₹{cart.total} / ₹{cart.budget}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                  <div
                    className={`h-full rounded-full transition-all ${
                      cart.within_budget ? "bg-emerald-500" : "bg-rose-500"
                    }`}
                    style={{ width: `${budgetPct}%` }}
                  />
                </div>
              </div>
            )}

            {/* Totals */}
            <div className="space-y-1 border-t border-zinc-100 pt-2.5 text-xs">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span>₹{cart.subtotal}</span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>GST (5%)</span>
                <span>₹{cart.tax}</span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>Delivery fee</span>
                <span>₹{cart.delivery_fee}</span>
              </div>
              <div className="flex justify-between pt-1 text-sm font-bold text-zinc-900">
                <span>Total</span>
                <span>₹{cart.total}</span>
              </div>
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Two-step checkout */}
            {!preview ? (
              <button
                type="button"
                disabled={busy}
                onClick={handlePreview}
                className="w-full rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-orange-700 disabled:opacity-50"
              >
                {busy ? "Validating guardrails..." : "Preview Order (Step 1 of 2)"}
              </button>
            ) : (
              <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Order Preview Verified
                </div>
                <p className="text-[11px] text-zinc-600">
                  Confirmation ID:{" "}
                  <code className="rounded bg-white px-1 py-0.5 text-[10px]">
                    {preview.confirmation_id.slice(0, 16)}…
                  </code>
                </p>

                {preview.high_value_requires_reconfirm && (
                  <label className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2 text-[11px] text-amber-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={highValueChecked}
                      onChange={(e) => setHighValueChecked(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      <AlertTriangle className="inline h-3.5 w-3.5 mr-1 text-amber-600" />
                      Order exceeds ₹2,000 (₹{preview.total}). I explicitly confirm placing this high-value order.
                    </span>
                  </label>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setPreview(null)}
                    className="flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={
                      busy ||
                      (preview.high_value_requires_reconfirm && !highValueChecked)
                    }
                    onClick={handlePlaceOrder}
                    className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {busy ? "Placing..." : `Confirm & Pay ₹${preview.total}`}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Active & Recent Orders */}
      {orders.length > 0 && (
        <div className="space-y-3">
          {orders.slice(0, 2).map((o) => (
            <OrderTracker
              key={o.id}
              order={o}
              onStatusChange={onOrderStatusChange}
            />
          ))}
        </div>
      )}
    </aside>
  );
}
