"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  Store,
  User,
  LogOut,
  LogIn,
  ShieldCheck,
  ChevronDown,
  MapPin,
  Check,
} from "lucide-react";
import { SUPPORTED_CITIES, type DietType, type Profile } from "@/lib/types";

const DIET_OPTIONS: Array<{ value: DietType; label: string }> = [
  { value: "veg", label: "Veg" },
  { value: "jain", label: "Jain" },
  { value: "eggetarian", label: "Eggetarian" },
  { value: "nonveg", label: "Non-Veg" },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active) {
          setProfile(d?.profile ?? null);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [pathname]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener("mousedown", handleOutside);
    }
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [menuOpen]);

  async function quickUpdate(patch: Partial<Pick<Profile, "city" | "diet_type">>) {
    if (!profile) return;
    setSaving(true);
    try {
      const resp = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (resp.ok) {
        const data = await resp.json();
        setProfile(data.profile);
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setProfile(null);
    setMenuOpen(false);
    router.push("/login");
    router.refresh();
  }

  const navLinks = [
    { href: "/chat", label: "Genie Chat", icon: Sparkles },
    { href: "/restaurants", label: "Restaurants", icon: Store },
    { href: "/profile", label: "Profile", icon: User },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 font-bold text-zinc-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 to-rose-600 text-white shadow-sm">
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="text-base tracking-tight">
              Twiggy <span className="text-orange-600">Genie</span>
            </span>
          </Link>

          <nav aria-label="Main navigation" className="hidden sm:flex items-center gap-1">
            {navLinks.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-orange-50 text-orange-700"
                      : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          {loaded && profile ? (
            <>
              {/* Clickable City & Diet Quick-Switcher Pill */}
              <div ref={dropdownRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-expanded={menuOpen}
                  aria-haspopup="true"
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{profile.city}</span>
                  <span className="text-emerald-400">•</span>
                  <span className="capitalize">{profile.diet_type}</span>
                  {profile.allergens.length > 0 && (
                    <span className="hidden lg:inline text-emerald-700">
                      • No {profile.allergens.slice(0, 2).join(", ")}
                    </span>
                  )}
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-emerald-600 transition-transform ${
                      menuOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-zinc-200 bg-white p-4 shadow-lg space-y-4 z-50">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-zinc-900">
                        Quick Preferences
                      </span>
                      {saving && (
                        <span className="text-[11px] font-medium text-orange-600">
                          Saving…
                        </span>
                      )}
                    </div>

                    {/* City Selector */}
                    <div>
                      <p className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                        <MapPin className="h-3 w-3" /> City
                      </p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {SUPPORTED_CITIES.map((c) => {
                          const active = profile.city === c;
                          return (
                            <button
                              key={c}
                              type="button"
                              disabled={saving}
                              onClick={() => quickUpdate({ city: c })}
                              className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                                active
                                  ? "border-orange-500 bg-orange-50 text-orange-700"
                                  : "border-zinc-200 text-zinc-700 hover:bg-zinc-50"
                              }`}
                            >
                              <span>{c}</span>
                              {active && <Check className="h-3.5 w-3.5 text-orange-600" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Diet Selector */}
                    <div>
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                        Diet Preference
                      </p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {DIET_OPTIONS.map((opt) => {
                          const active = profile.diet_type === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              disabled={saving}
                              onClick={() => quickUpdate({ diet_type: opt.value })}
                              className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                                active
                                  ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                                  : "border-zinc-200 text-zinc-700 hover:bg-zinc-50"
                              }`}
                            >
                              <span>{opt.label}</span>
                              {active && <Check className="h-3.5 w-3.5 text-emerald-600" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="border-t border-zinc-100 pt-2.5 flex justify-between items-center">
                      <Link
                        href="/profile"
                        onClick={() => setMenuOpen(false)}
                        className="text-xs font-semibold text-orange-600 hover:underline"
                      >
                        Manage allergies &amp; budget →
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </>
          ) : loaded ? (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign in
              </Link>
              <Link
                href="/signup"
                className="inline-flex items-center rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
              >
                Get started
              </Link>
            </div>
          ) : null}
        </div>
      </div>

      {/* Mobile bottom-strip nav */}
      <nav
        aria-label="Mobile navigation"
        className="flex sm:hidden border-t border-zinc-100 bg-white px-2 py-1 justify-around"
      >
        {navLinks.map(({ href, label, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                active ? "bg-orange-50 text-orange-700" : "text-zinc-600"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
