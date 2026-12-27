"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Star,
  Clock,
  Users,
  Plus,
  ShieldAlert,
  CheckCircle2,
  X,
  Tag,
  Sparkles,
} from "lucide-react";
import { SUPPORTED_CITIES } from "@/lib/types";

interface RestaurantCard {
  id: string;
  name: string;
  city: string;
  cuisines: string[];
  description: string;
  rating: number;
  price_band: number;
  open_hours: string;
  is_open_now: boolean;
  delivery_fee: number;
  eta_mins: number;
}

interface MenuItemCard {
  id: string;
  name: string;
  price: number;
  diet_type: string;
  jain_friendly: boolean;
  allergens: string[];
  spice_level: string;
  rating: number;
  safe_for_user?: boolean;
  blocked_reasons?: string[];
}

export default function RestaurantsPage() {
  const router = useRouter();
  const [city, setCity] = useState<string>("Bengaluru");
  const [query, setQuery] = useState("");
  const [openOnly, setOpenOnly] = useState(true);
  const [restaurants, setRestaurants] = useState<RestaurantCard[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedRest, setSelectedRest] = useState<RestaurantCard | null>(null);
  const [menuItems, setMenuItems] = useState<MenuItemCard[]>([]);
  const [menuLoading, setMenuLoading] = useState(false);
  const [offers, setOffers] = useState<
    Array<{ id: string; code: string; badge: string; title: string; subtitle: string }>
  >([]);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/offers")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.offers) setOffers(d.offers);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({
      city,
      open_only: String(openOnly),
      limit: "40",
    });
    if (query.trim()) params.set("query", query.trim());

    fetch(`/api/restaurants?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => setRestaurants(d.restaurants ?? []))
      .catch(() => setRestaurants([]))
      .finally(() => setLoading(false));
  }, [city, query, openOnly]);

  async function openMenu(rest: RestaurantCard) {
    setSelectedRest(rest);
    setMenuLoading(true);
    setToast(null);
    try {
      const resp = await fetch(
        `/api/restaurants/${rest.id}/menu?include_incompatible=true`
      );
      const data = await resp.json();
      setMenuItems(data.items ?? []);
    } finally {
      setMenuLoading(false);
    }
  }

  async function handleAdd(item: MenuItemCard) {
    setToast(null);
    const resp = await fetch("/api/cart/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ menu_item_id: item.id, quantity: 1 }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      setToast({ type: "err", text: data.message || "Could not add item." });
    } else {
      setToast({ type: "ok", text: `Added ${item.name} to cart!` });
    }
  }

  async function handleStartGroupOrder(rest: RestaurantCard) {
    setToast(null);
    const resp = await fetch("/api/group-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        restaurant_id: rest.id,
        title: `Group Order at ${rest.name}`,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      setToast({
        type: "err",
        text: data.message || "Sign in to start a group order.",
      });
    } else if (data.group?.share_code) {
      router.push(`/group/${data.group.share_code}`);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">
            Explore Restaurants
          </h1>
          <p className="text-xs text-zinc-500">
            120 curated restaurants across 6 Indian cities with real-time diet & allergen filtering.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by city"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-800"
          >
            {SUPPORTED_CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search cuisine or name…"
              className="rounded-xl border border-zinc-200 bg-white pl-8 pr-3 py-2 text-xs focus:border-orange-500 focus:outline-none"
            />
          </div>

          <label className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-700 cursor-pointer">
            <input
              type="checkbox"
              checked={openOnly}
              onChange={(e) => setOpenOnly(e.target.checked)}
            />
            Open now
          </label>
        </div>
      </div>

      {offers.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {offers.map((o) => (
            <div
              key={o.id}
              className="rounded-2xl border border-orange-200 bg-gradient-to-r from-orange-50 to-amber-50 px-4 py-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-orange-700">
                  <Tag className="h-3 w-3" />
                  {o.badge}
                </span>
                <span className="rounded bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-orange-700 border border-orange-200">
                  {o.code}
                </span>
              </div>
              <p className="mt-1 text-xs font-bold text-zinc-900">{o.title}</p>
              <p className="mt-0.5 text-[11px] text-zinc-600">{o.subtitle}</p>
            </div>
          ))}
        </div>
      )}

      {toast && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            toast.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {toast.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <ShieldAlert className="h-4 w-4" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Restaurant cards */}
        <div
          className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${
            selectedRest ? "lg:col-span-7" : "lg:col-span-12 lg:grid-cols-3"
          }`}
        >
          {loading ? (
            <p className="text-sm text-zinc-500">Loading restaurants…</p>
          ) : restaurants.length === 0 ? (
            <p className="text-sm text-zinc-500">
              No restaurants matched your filters in {city}. Try unchecking &ldquo;Open now&rdquo; or clearing search.
            </p>
          ) : (
            restaurants.map((r) => (
              <div
                key={r.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-xs transition-all hover:border-orange-300 ${
                  selectedRest?.id === r.id
                    ? "border-orange-500 ring-1 ring-orange-200"
                    : "border-zinc-200"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      {r.id.startsWith("BLR") && (
                        <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          <Sparkles className="h-2.5 w-2.5" />
                          Bengaluru Legend
                        </span>
                      )}
                      <h2 className="text-sm font-bold text-zinc-900">{r.name}</h2>
                      <p className="text-xs text-zinc-500">
                        {r.cuisines.join(", ")} • {"₹".repeat(r.price_band)}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-0.5 rounded-lg bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                      <Star className="h-3 w-3 fill-emerald-600 text-emerald-600" />
                      {r.rating.toFixed(1)}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" /> {r.eta_mins} mins
                    </span>
                    <span>•</span>
                    <span>₹{r.delivery_fee} delivery</span>
                    <span>•</span>
                    <span
                      className={
                        r.is_open_now
                          ? "font-medium text-emerald-600"
                          : "font-medium text-rose-600"
                      }
                    >
                      {r.is_open_now ? `Open (${r.open_hours})` : "Closed"}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => openMenu(r)}
                    className="flex-1 rounded-xl bg-orange-600 px-3 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    View Menu
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartGroupOrder(r)}
                    title="Start a shareable group order"
                    className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    <Users className="h-3.5 w-3.5" />
                    Group
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Side Menu Drawer */}
        {selectedRest && (
          <aside className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm lg:col-span-5 h-fit sticky top-20 max-h-[80vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-zinc-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-zinc-900">
                  {selectedRest.name}
                </h2>
                <p className="text-xs text-zinc-500">
                  {selectedRest.city} • {selectedRest.open_hours}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRest(null)}
                aria-label="Close menu"
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {menuLoading ? (
              <p className="py-6 text-xs text-zinc-500">Loading menu…</p>
            ) : (
              <ul className="mt-3 divide-y divide-zinc-100">
                {menuItems.map((item) => {
                  const blocked = item.safe_for_user === false;
                  return (
                    <li
                      key={item.id}
                      className={`flex items-center justify-between gap-3 py-3 ${
                        blocked ? "opacity-55" : ""
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold text-zinc-900">
                            {item.name}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              item.jain_friendly
                                ? "bg-violet-100 text-violet-700"
                                : item.diet_type === "veg"
                                ? "bg-emerald-100 text-emerald-700"
                                : item.diet_type === "eggetarian"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-rose-100 text-rose-700"
                            }`}
                          >
                            {item.jain_friendly ? "Jain" : item.diet_type}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-zinc-500">
                          ₹{item.price} • {item.spice_level}
                          {item.allergens.length > 0
                            ? ` • Contains: ${item.allergens.join(", ")}`
                            : ""}
                        </p>
                        {blocked && item.blocked_reasons && (
                          <p className="mt-0.5 text-[10px] font-medium text-rose-600">
                            Blocked: {item.blocked_reasons.join(" · ")}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={blocked || !selectedRest.is_open_now}
                        onClick={() => handleAdd(item)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
