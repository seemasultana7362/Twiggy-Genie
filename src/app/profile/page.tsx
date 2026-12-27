"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { KeyRound, Copy, Check, Save, Plug, ShieldCheck } from "lucide-react";
import {
  SUPPORTED_CITIES,
  type DietType,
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
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [mintedToken, setMintedToken] = useState<string | null>(null);
  const [tokenLabel, setTokenLabel] = useState("Claude Desktop");
  const [minting, setMinting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setProfile(d?.profile ?? null))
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
      setSavedMsg("Profile saved! All guardrails updated immediately.");
    }
    setSaving(false);
  }

  async function handleMintToken() {
    setMinting(true);
    const resp = await fetch("/api/profile/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: tokenLabel }),
    });
    if (resp.ok) {
      const data = await resp.json();
      setMintedToken(data.token);
    }
    setMinting(false);
  }

  function copyText(id: string, text: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  if (loading) {
    return <div className="p-8 text-sm text-zinc-500">Loading profile…</div>;
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-md px-4 py-14 text-center space-y-4">
        <p className="text-sm text-zinc-600">
          Please sign in to manage your dietary profile and MCP Bearer tokens.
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

  const appOrigin =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const displayToken = mintedToken || "<YOUR_MCP_BEARER_TOKEN>";

  const claudeConfig = JSON.stringify(
    {
      mcpServers: {
        "twiggy-genie": {
          url: `${appOrigin}/mcp`,
          headers: {
            Authorization: `Bearer ${displayToken}`,
          },
        },
      },
    },
    null,
    2
  );

  const cursorConfig = JSON.stringify(
    {
      mcpServers: {
        "twiggy-genie": {
          type: "http",
          url: `${appOrigin}/mcp`,
          headers: {
            Authorization: `Bearer ${displayToken}`,
          },
        },
      },
    },
    null,
    2
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Safety & Dietary Profile */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs lg:col-span-6">
        <div className="flex items-center gap-2 text-emerald-700 text-xs font-semibold">
          <ShieldCheck className="h-4 w-4" />
          Deterministic Guardrail Profile
        </div>
        <h1 className="mt-1 text-lg font-bold text-zinc-900">
          Food &amp; Safety Preferences
        </h1>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-zinc-700">Name</label>
              <input
                type="text"
                value={profile.full_name}
                onChange={(e) =>
                  setProfile({ ...profile, full_name: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700">City</label>
              <select
                value={profile.city}
                onChange={(e) => setProfile({ ...profile, city: e.target.value })}
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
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
              Delivery Address
            </label>
            <input
              type="text"
              value={profile.address}
              onChange={(e) =>
                setProfile({ ...profile, address: e.target.value })
              }
              className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700">Diet</label>
              <select
                value={profile.diet_type}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    diet_type: e.target.value as DietType,
                  })
                }
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
              >
                <option value="veg">Veg</option>
                <option value="jain">Jain</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="nonveg">Non-Veg</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700">
                Budget (₹)
              </label>
              <input
                type="number"
                value={profile.default_budget ?? ""}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    default_budget: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700">
                Spice
              </label>
              <select
                value={profile.spice_preference}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    spice_preference: e.target.value as SpiceLevel,
                  })
                }
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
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
              Allergens (Hard Blocked)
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
                    className={`rounded-full border px-3 py-1 text-xs font-medium ${
                      active
                        ? "border-rose-400 bg-rose-50 text-rose-700"
                        : "border-zinc-200 bg-zinc-50 text-zinc-600"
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
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
              {savedMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save Profile"}
          </button>
        </form>
      </section>

      {/* Right: Remote MCP Token & Client Configs */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs space-y-5 lg:col-span-6">
        <div>
          <div className="flex items-center gap-2 text-orange-600 text-xs font-semibold">
            <Plug className="h-4 w-4" />
            Remote MCP Server ({appOrigin}/mcp)
          </div>
          <h2 className="mt-1 text-lg font-bold text-zinc-900">
            Connect Claude Desktop, Cursor, or MCP Inspector
          </h2>
          <p className="mt-1 text-xs text-zinc-500">
            Mint a personal Bearer token (stored as a SHA-256 hash) to order via any MCP-compatible AI client.
          </p>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={tokenLabel}
            onChange={(e) => setTokenLabel(e.target.value)}
            placeholder="Token label (e.g. Claude Desktop)"
            className="flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-xs"
          />
          <button
            type="button"
            disabled={minting}
            onClick={handleMintToken}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            <KeyRound className="h-3.5 w-3.5" />
            {minting ? "Minting..." : "Mint Token"}
          </button>
        </div>

        {mintedToken && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-2">
            <p className="text-xs font-semibold text-amber-900">
              Copy your token now — it won&apos;t be shown again:
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 truncate rounded bg-white px-2.5 py-1.5 text-[11px] font-mono text-zinc-900 border border-amber-200">
                {mintedToken}
              </code>
              <button
                type="button"
                onClick={() => copyText("token", mintedToken)}
                className="rounded-lg border border-amber-300 bg-white p-1.5 text-amber-800 hover:bg-amber-100"
              >
                {copiedId === "token" ? (
                  <Check className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        )}

        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-semibold text-zinc-700">
                Claude Desktop / Remote MCP Config
              </span>
              <button
                type="button"
                onClick={() => copyText("claude", claudeConfig)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-600 hover:underline"
              >
                {copiedId === "claude" ? "Copied!" : "Copy JSON"}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl bg-zinc-900 p-3 text-[11px] text-zinc-100">
              {claudeConfig}
            </pre>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-semibold text-zinc-700">
                Cursor (.cursor/mcp.json)
              </span>
              <button
                type="button"
                onClick={() => copyText("cursor", cursorConfig)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-600 hover:underline"
              >
                {copiedId === "cursor" ? "Copied!" : "Copy JSON"}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl bg-zinc-900 p-3 text-[11px] text-zinc-100">
              {cursorConfig}
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
}
