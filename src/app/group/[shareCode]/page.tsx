"use client";

import { use, useCallback, useEffect, useState } from "react";
import { Users, Plus, Copy, Check, ShieldAlert } from "lucide-react";
import type { DietType } from "@/lib/types";

interface GroupItem {
  id: string;
  participant_name: string;
  diet_type: string;
  allergens: string[];
  item_name: string;
  price: number;
  quantity: number;
  line_total: number;
}

interface GroupData {
  share_code: string;
  title: string;
  city: string;
  status: string;
  restaurant: { id: string; name: string; city: string; open_hours: string };
  items: GroupItem[];
  menu: Array<{
    id: string;
    name: string;
    price: number;
    diet_type: string;
    jain_friendly: boolean;
    allergens: string[];
  }>;
  subtotal: number;
  tax: number;
  delivery_fee: number;
  total: number;
  split_by_participant: Record<string, number>;
}

export default function GroupOrderPage({
  params,
}: {
  params: Promise<{ shareCode: string }>;
}) {
  const { shareCode } = use(params);
  const [group, setGroup] = useState<GroupData | null>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [diet, setDiet] = useState<DietType>("veg");
  const [allergensRaw, setAllergensRaw] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadGroup = useCallback(async () => {
    const resp = await fetch(`/api/group-orders/${shareCode}`);
    if (resp.ok) {
      const data = await resp.json();
      setGroup(data.group);
    }
    setLoading(false);
  }, [shareCode]);

  useEffect(() => {
    loadGroup();
  }, [loadGroup]);

  async function addItem(menuItemId: string) {
    if (!name.trim()) {
      setError("Enter your name before adding an item.");
      return;
    }
    setError(null);
    const allergens = allergensRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const resp = await fetch(`/api/group-orders/${shareCode}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        participant_name: name.trim(),
        diet_type: diet,
        allergens,
        menu_item_id: menuItemId,
        quantity: 1,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      setError(data.message || "Blocked by dietary/allergen guardrails.");
    } else {
      setGroup(data.group);
    }
  }

  function copyLink() {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (loading) {
    return <div className="p-8 text-sm text-zinc-500">Loading group order…</div>;
  }

  if (!group) {
    return (
      <div className="mx-auto max-w-lg p-8 text-center text-sm text-zinc-600">
        Group order <strong>{shareCode}</strong> not found.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600">
            <Users className="h-4 w-4" />
            Group Order • Code {group.share_code}
          </span>
          <h1 className="mt-1 text-xl font-bold text-zinc-900">
            {group.title}
          </h1>
          <p className="text-xs text-zinc-500">
            {group.restaurant.name} ({group.city}) • Each participant&apos;s own diet &amp; allergens are enforced server-side.
          </p>
        </div>

        <button
          type="button"
          onClick={copyLink}
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          {copied ? "Link Copied" : "Share Invite Link"}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Participant profile + menu */}
        <div className="space-y-4 lg:col-span-8">
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700">Your Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Priya"
                className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700">Your Diet</label>
              <select
                value={diet}
                onChange={(e) => setDiet(e.target.value as DietType)}
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs"
              >
                <option value="veg">Veg</option>
                <option value="jain">Jain</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="nonveg">Non-Veg</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700">
                Allergens (comma-separated)
              </label>
              <input
                type="text"
                value={allergensRaw}
                onChange={(e) => setAllergensRaw(e.target.value)}
                placeholder="peanut, dairy"
                className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-1.5 text-xs"
              />
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="rounded-2xl border border-zinc-200 bg-white p-4">
            <h2 className="text-sm font-bold text-zinc-900 mb-3">
              Menu — {group.restaurant.name}
            </h2>
            <ul className="divide-y divide-zinc-100">
              {group.menu.map((m) => (
                <li key={m.id} className="flex items-center justify-between py-2.5 gap-3">
                  <div>
                    <p className="text-xs font-semibold text-zinc-900">
                      {m.name}{" "}
                      <span className="ml-1 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] uppercase text-zinc-600">
                        {m.jain_friendly ? "Jain" : m.diet_type}
                      </span>
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      ₹{m.price}
                      {m.allergens.length > 0 ? ` • ${m.allergens.join(", ")}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addItem(m.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-orange-50 border border-orange-200 px-2.5 py-1 text-xs font-semibold text-orange-700 hover:bg-orange-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Group cart + cost split */}
        <aside className="rounded-2xl border border-zinc-200 bg-white p-4 h-fit space-y-4 lg:col-span-4">
          <h2 className="text-sm font-bold text-zinc-900">
            Group Cart ({group.items.length} items)
          </h2>

          {group.items.length === 0 ? (
            <p className="text-xs text-zinc-500">No items added yet.</p>
          ) : (
            <>
              <ul className="divide-y divide-zinc-100 text-xs">
                {group.items.map((i) => (
                  <li key={i.id} className="py-2 flex justify-between gap-2">
                    <div>
                      <p className="font-medium text-zinc-900">{i.item_name}</p>
                      <p className="text-[11px] text-zinc-500">
                        {i.participant_name} ({i.diet_type}) × {i.quantity}
                      </p>
                    </div>
                    <span className="font-semibold">₹{i.line_total}</span>
                  </li>
                ))}
              </ul>

              <div className="border-t border-zinc-100 pt-3 space-y-1 text-xs">
                <p className="font-semibold text-zinc-800 mb-1">Split by Participant</p>
                {Object.entries(group.split_by_participant).map(([person, amt]) => (
                  <div key={person} className="flex justify-between text-zinc-600">
                    <span>{person}</span>
                    <span>₹{amt}</span>
                  </div>
                ))}
              </div>

              <div className="border-t border-zinc-100 pt-3 space-y-1 text-xs">
                <div className="flex justify-between text-zinc-600">
                  <span>Subtotal</span>
                  <span>₹{group.subtotal}</span>
                </div>
                <div className="flex justify-between text-zinc-600">
                  <span>GST (5%)</span>
                  <span>₹{group.tax}</span>
                </div>
                <div className="flex justify-between text-zinc-600">
                  <span>Delivery</span>
                  <span>₹{group.delivery_fee}</span>
                </div>
                <div className="flex justify-between pt-1 text-sm font-bold text-zinc-900">
                  <span>Group Total</span>
                  <span>₹{group.total}</span>
                </div>
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
