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
  CreditCard,
  Smartphone,
  Banknote,
  Tag,
  Lock,
  Loader2,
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

type PaymentMethod = "upi" | "card" | "cod";

const PROMO_CODES: Record<string, { label: string; maxOff: number; pct?: number; flat?: number }> = {
  GENIE50: { label: "50% OFF (up to ₹150)", pct: 0.5, maxOff: 150 },
  USUAL20: { label: "20% OFF (up to ₹120)", pct: 0.2, maxOff: 120 },
  BLRLEGEND: { label: "Free Delivery", flat: 35, maxOff: 55 },
  DBC25: { label: "25% OFF (up to ₹100)", pct: 0.25, maxOff: 100 },
  FAV100: { label: "Flat ₹100 OFF", flat: 100, maxOff: 100 },
};

export function CartPanel({
  cart,
  orders,
  onRefresh,
  onOrderPlaced,
  onOrderStatusChange,
}: CartPanelProps) {
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [highValueChecked, setHighValueChecked] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("upi");
  const [upiApp, setUpiApp] = useState<"GPay" | "PhonePe" | "Paytm">("GPay");
  const [upiId, setUpiId] = useState("foodie@okaxis");
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState(false);
  const [paymentSuccessNote, setPaymentSuccessNote] = useState<string | null>(null);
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
    setAppliedPromo(null);
    setErrorMsg(null);
    try {
      await fetch("/api/cart", { method: "DELETE" });
      onRefresh();
    } finally {
      setBusy(false);
    }
  }

  function handleApplyPromo(codeRaw?: string) {
    const code = (codeRaw ?? promoInput).trim().toUpperCase();
    if (!code) return;
    if (PROMO_CODES[code]) {
      setAppliedPromo(code);
      setPromoInput(code);
      setErrorMsg(null);
    } else {
      setErrorMsg(`Invalid promo code "${code}". Try GENIE50, USUAL20, BLRLEGEND, or DBC25.`);
    }
  }

  function computeDiscount(subtotal: number, deliveryFee: number): number {
    if (!appliedPromo || !PROMO_CODES[appliedPromo]) return 0;
    const rule = PROMO_CODES[appliedPromo];
    if (appliedPromo === "BLRLEGEND") return deliveryFee;
    if (rule.pct) return Math.min(rule.maxOff, Math.round(subtotal * rule.pct));
    if (rule.flat) return Math.min(rule.maxOff, subtotal > 150 ? rule.flat : 0);
    return 0;
  }

  async function handlePreview() {
    setBusy(true);
    setErrorMsg(null);
    setPaymentSuccessNote(null);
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

  async function handlePayAndPlaceOrder() {
    if (!preview) return;
    setPaying(true);
    setBusy(true);
    setErrorMsg(null);

    try {
      // Smooth realistic payment verification step (simulated demo checkout)
      await new Promise((r) => setTimeout(r, 900));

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
        const methodLabel =
          paymentMethod === "upi"
            ? `${upiApp} UPI`
            : paymentMethod === "card"
            ? "Card •••• 4242"
            : "Cash on Delivery";
        setPaymentSuccessNote(`Paid via ${methodLabel} — Order confirmed!`);
        setPreview(null);
        setAppliedPromo(null);
        setPromoInput("");
        setHighValueChecked(false);
        onOrderPlaced?.(data.order);
        onRefresh();
      }
    } finally {
      setPaying(false);
      setBusy(false);
    }
  }

  const budgetPct =
    cart?.budget && cart.budget > 0
      ? Math.min(100, Math.round((cart.total / cart.budget) * 100))
      : null;

  const discount = cart ? computeDiscount(cart.subtotal, cart.delivery_fee) : 0;
  const payableTotal = cart ? Math.max(0, cart.total - discount) : 0;

  return (
    <aside className="flex flex-col gap-4">
      {/* Live Cart & Checkout Card */}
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

        {paymentSuccessNote && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{paymentSuccessNote}</span>
          </div>
        )}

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

            {/* Promo Code Bar */}
            <div className="rounded-xl border border-dashed border-orange-200 bg-orange-50/40 p-2.5 space-y-2">
              <div className="flex items-center gap-1.5">
                <Tag className="h-3.5 w-3.5 text-orange-600" />
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  placeholder="Promo code (GENIE50, USUAL20)"
                  className="flex-1 bg-transparent text-xs text-zinc-800 placeholder:text-zinc-400 focus:outline-none uppercase"
                />
                <button
                  type="button"
                  onClick={() => handleApplyPromo()}
                  className="rounded-lg bg-orange-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-orange-700"
                >
                  Apply
                </button>
              </div>
              {appliedPromo ? (
                <p className="text-[11px] font-medium text-emerald-700">
                  ✓ <strong>{appliedPromo}</strong> applied — saving ₹{discount}!
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {["GENIE50", "BLRLEGEND", "USUAL20"].map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => handleApplyPromo(code)}
                      className="rounded-md border border-orange-200 bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-orange-700 hover:bg-orange-100"
                    >
                      {code}
                    </button>
                  ))}
                </div>
              )}
            </div>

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
              {discount > 0 && (
                <div className="flex justify-between font-medium text-emerald-700">
                  <span>Offer ({appliedPromo})</span>
                  <span>−₹{discount}</span>
                </div>
              )}
              <div className="flex justify-between pt-1 text-sm font-bold text-zinc-900">
                <span>To Pay</span>
                <span>₹{payableTotal}</span>
              </div>
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Two-step checkout + Payment Options */}
            {!preview ? (
              <button
                type="button"
                disabled={busy}
                onClick={handlePreview}
                className="w-full rounded-xl bg-gradient-to-r from-orange-600 to-rose-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
              >
                {busy ? "Checking availability..." : "Proceed to Pay →"}
              </button>
            ) : (
              <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                    <Lock className="h-3.5 w-3.5 text-emerald-600" />
                    Choose Payment Method
                  </span>
                  <span className="text-[10px] font-medium text-zinc-500">
                    Demo Checkout
                  </span>
                </div>

                {/* Payment Method Tabs */}
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("upi")}
                    className={`flex flex-col items-center gap-1 rounded-lg border py-2 text-[11px] font-semibold transition-colors ${
                      paymentMethod === "upi"
                        ? "border-orange-500 bg-white text-orange-700 shadow-xs"
                        : "border-zinc-200 bg-white/60 text-zinc-600"
                    }`}
                  >
                    <Smartphone className="h-4 w-4" />
                    UPI
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("card")}
                    className={`flex flex-col items-center gap-1 rounded-lg border py-2 text-[11px] font-semibold transition-colors ${
                      paymentMethod === "card"
                        ? "border-orange-500 bg-white text-orange-700 shadow-xs"
                        : "border-zinc-200 bg-white/60 text-zinc-600"
                    }`}
                  >
                    <CreditCard className="h-4 w-4" />
                    Card
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("cod")}
                    className={`flex flex-col items-center gap-1 rounded-lg border py-2 text-[11px] font-semibold transition-colors ${
                      paymentMethod === "cod"
                        ? "border-orange-500 bg-white text-orange-700 shadow-xs"
                        : "border-zinc-200 bg-white/60 text-zinc-600"
                    }`}
                  >
                    <Banknote className="h-4 w-4" />
                    Cash
                  </button>
                </div>

                {/* Payment Method Details */}
                {paymentMethod === "upi" && (
                  <div className="space-y-2 rounded-lg bg-white p-2.5 border border-zinc-200">
                    <div className="flex gap-1.5">
                      {(["GPay", "PhonePe", "Paytm"] as const).map((app) => (
                        <button
                          key={app}
                          type="button"
                          onClick={() => setUpiApp(app)}
                          className={`flex-1 rounded-md border py-1 text-[11px] font-semibold ${
                            upiApp === app
                              ? "border-orange-400 bg-orange-50 text-orange-700"
                              : "border-zinc-200 text-zinc-600"
                          }`}
                        >
                          {app}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="yourname@okaxis"
                      className="w-full rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs focus:border-orange-500 focus:outline-none"
                    />
                  </div>
                )}

                {paymentMethod === "card" && (
                  <div className="rounded-lg bg-gradient-to-r from-zinc-900 to-zinc-700 p-3 text-white space-y-1">
                    <p className="text-[10px] uppercase tracking-wider text-zinc-300">
                      Saved Demo Card (No real charge)
                    </p>
                    <p className="font-mono text-xs tracking-widest">
                      •••• •••• •••• 4242
                    </p>
                    <p className="text-[10px] text-zinc-300">EXP 09/29 • VISA</p>
                  </div>
                )}

                {paymentMethod === "cod" && (
                  <p className="rounded-lg bg-white px-2.5 py-2 text-[11px] text-zinc-600 border border-zinc-200">
                    Pay ₹{payableTotal} via cash or UPI QR when your order arrives.
                  </p>
                )}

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
                      Order exceeds ₹2,000 (₹{preview.total}). I confirm placing this high-value order.
                    </span>
                  </label>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setPreview(null)}
                    className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={
                      busy ||
                      (preview.high_value_requires_reconfirm && !highValueChecked)
                    }
                    onClick={handlePayAndPlaceOrder}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {paying ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Processing Payment…
                      </>
                    ) : paymentMethod === "cod" ? (
                      `Place Order • ₹${payableTotal}`
                    ) : (
                      `Pay ₹${payableTotal} via ${paymentMethod === "upi" ? upiApp : "Card"}`
                    )}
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
