"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Save,
  ShieldCheck,
  MapPin,
  Receipt,
  Sparkles,
  CheckCircle2,
} from "lucide-react";
import {
  SUPPORTED_CITIES,
  type DietType,
  type OrderRecord,
  type Profile,
  type SpiceLevel,
} from "@/lib/types";

const COMMON_ALLERGENS = [
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
  "sesame",
];

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/profile").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/orders").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([pData, oData]) => {
        setProfile(pData?.profile ?? null);
        setOrders(oData?.orders ?? []);
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setSavedMsg(null);
    const resp = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: profile.full_name,
        city: profile.city,
        address: profile.address,
        diet_type: profile.diet_type,
        allergens: profile.allergens,
        default_budget: profile.default_budget,
        spice_preference: profile.spice_preference,
      }),
    });
    if (resp.ok) {
      const data = await resp.json();
      setProfile(data.profile);
      setSavedMsg("Profile updated! Your food preferences are saved.");
    }
    setSaving(false);
  }

  if (loading) {
    return <div className="p-8 text-sm text-zinc-500">Loading your profile…</div>;
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-md px-4 py-14 text-center space-y-4">
        <p className="text-sm text-zinc-600">
          Please sign in to view and manage your Twiggy profile.
        </p>
        <Link
          href="/login"
          className="inline-flex rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
        >
          Sign in
        </Link>
      </div>
    );
  }

  const initials = (profile.full_name || "TG")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const learnedEntries = Object.entries(profile.learned_preferences ?? {});

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      {/* Consumer Profile Header Banner (Swiggy/Zomato style) */}
      <section className="rounded-2xl bg-gradient-to-r from-orange-600 to-rose-600 p-6 text-white shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-xl font-extrabold backdrop-blur">
              {initials}
            </div>
            <div>
              <h1 className="text-xl font-bold">
                {profile.full_name || "Twiggy Foodie"}
              </h1>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-orange-100">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {profile.address ? `${profile.address}, ` : ""}
                  {profile.city}
                </span>
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 capitalize">
                  {profile.diet_type}
                </span>
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 capitalize">
                  {profile.spice_preference.replace("_", " ")} spice
                </span>
                {profile.default_budget && (
                  <span className="rounded-full bg-white/20 px-2.5 py-0.5">
                    Budget ₹{profile.default_budget}
                  </span>
                )}
                {profile.allergens.length > 0 && (
                  <span className="rounded-full bg-rose-900/40 px-2.5 py-0.5">
                    No {profile.allergens.join(", ")}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-2xl font-extrabold">{orders.length}</p>
            <p className="text-xs text-orange-100">Past Orders</p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Personal Details & Food Preferences */}
        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs lg:col-span-7">
          <div className="flex items-center gap-2 text-emerald-700 text-xs font-semibold">
            <ShieldCheck className="h-4 w-4" />
            Account &amp; Food Preferences
          </div>
          <h2 className="mt-1 text-lg font-bold text-zinc-900">
            Delivery &amp; Dietary Details
          </h2>

          <form onSubmit={handleSave} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-zinc-700">
                  Full Name
                </label>
                <input
                  type="text"
                  value={profile.full_name}
                  onChange={(e) =>
                    setProfile({ ...profile, full_name: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700">
                  City
                </label>
                <select
                  value={profile.city}
                  onChange={(e) =>
                    setProfile({ ...profile, city: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
                >
                  {SUPPORTED_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700">
                Saved Delivery Address
              </label>
              <input
                type="text"
                value={profile.address}
                onChange={(e) =>
                  setProfile({ ...profile, address: e.target.value })
                }
                placeholder="House / Flat, Street, Landmark"
                className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700">
                  Diet
                </label>
                <select
                  value={profile.diet_type}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      diet_type: e.target.value as DietType,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
                >
                  <option value="veg">Veg</option>
                  <option value="jain">Jain</option>
                  <option value="eggetarian">Eggetarian</option>
                  <option value="nonveg">Non-Veg</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700">
                  Default Budget (₹)
                </label>
                <input
                  type="number"
                  value={profile.default_budget ?? ""}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      default_budget: e.target.value
                        ? Number(e.target.value)
                        : null,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700">
                  Spice Level
                </label>
                <select
                  value={profile.spice_preference}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      spice_preference: e.target.value as SpiceLevel,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
                >
                  <option value="mild">Mild</option>
                  <option value="medium">Medium</option>
                  <option value="spicy">Spicy</option>
                  <option value="extra_spicy">Extra Spicy</option>
                </select>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-zinc-700">
                Allergies (We automatically block dishes containing these)
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {COMMON_ALLERGENS.map((a) => {
                  const active = profile.allergens.includes(a);
                  return (
                    <button
                      key={a}
                      type="button"
                      onClick={() =>
                        setProfile({
                          ...profile,
                          allergens: active
                            ? profile.allergens.filter((x) => x !== a)
                            : [...profile.allergens, a],
                        })
                      }
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "border-rose-400 bg-rose-50 text-rose-700"
                          : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100"
                      }`}
                    >
                      {active ? "✕ " : "+ "}
                      {a.replace("_", " ")}
                    </button>
                  );
                })}
              </div>
            </div>

            {savedMsg && (
              <p className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {savedMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </form>
        </section>

        {/* Right: Past Orders & Genie Taste Memory */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2 text-orange-600 text-xs font-semibold">
              <Receipt className="h-4 w-4" />
              Order History
            </div>
            <h2 className="mt-1 text-base font-bold text-zinc-900">
              Your Recent Orders
            </h2>

            {orders.length === 0 ? (
              <div className="mt-4 rounded-xl bg-zinc-50 p-5 text-center space-y-2">
                <p className="text-xs text-zinc-500">
                  You haven&apos;t placed an order yet.
                </p>
                <Link
                  href="/chat"
                  className="inline-flex rounded-lg bg-orange-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
                >
                  Order with Genie
                </Link>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-zinc-100">
                {orders.slice(0, 6).map((o) => (
                  <li key={o.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-zinc-900">
                        {o.restaurant_name}
                      </p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          o.status === "DELIVERED"
                            ? "bg-emerald-100 text-emerald-700"
                            : o.status === "CANCELLED"
                            ? "bg-rose-100 text-rose-700"
                            : "bg-orange-100 text-orange-700"
                        }`}
                      >
                        {o.status.replace(/_/g, " ")}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 truncate">
                      {(o.items_snapshot ?? [])
                        .map((i) => `${i.quantity}× ${i.name}`)
                        .join(", ")}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-zinc-400">
                      <span>
                        {new Date(o.placed_at).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      <span className="font-semibold text-zinc-800">
                        ₹{o.total}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {learnedEntries.length > 0 && (
            <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs">
              <div className="flex items-center gap-2 text-violet-600 text-xs font-semibold">
                <Sparkles className="h-4 w-4" />
                Genie Taste Memory
              </div>
              <h2 className="mt-1 text-base font-bold text-zinc-900">
                Things Genie Remembers About You
              </h2>
              <ul className="mt-3 space-y-2 text-xs">
                {learnedEntries.map(([k, v]) => (
                  <li
                    key={k}
                    className="flex justify-between rounded-lg bg-zinc-50 px-3 py-2"
                  >
                    <span className="font-medium capitalize text-zinc-600">
                      {k.replace(/_/g, " ")}
                    </span>
                    <span className="font-semibold text-zinc-900">
                      {String(v)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
