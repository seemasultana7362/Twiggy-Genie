"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Sparkles, Mail, Phone, CheckCircle2, ShieldCheck } from "lucide-react";
import { SUPPORTED_CITIES, type DietType, type SpiceLevel } from "@/lib/types";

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

export default function SignupPage() {
  const router = useRouter();
  const [contactType, setContactType] = useState<"email" | "phone">("email");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  // OTP state
  const [otpToken, setOtpToken] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState("");
  const [demoOtpHint, setDemoOtpHint] = useState<string | null>(null);
  const [otpVerifiedToken, setOtpVerifiedToken] = useState<string | null>(null);
  const [otpBusy, setOtpBusy] = useState(false);

  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [city, setCity] = useState<string>("Bengaluru");
  const [address, setAddress] = useState("");
  const [dietType, setDietType] = useState<DietType>("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState<string>("600");
  const [spicePreference, setSpicePreference] = useState<SpiceLevel>("medium");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function switchContactType(next: "email" | "phone") {
    setContactType(next);
    setOtpToken(null);
    setOtpInput("");
    setDemoOtpHint(null);
    setOtpVerifiedToken(null);
    setError(null);
  }

  function toggleAllergen(a: string) {
    setAllergens((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );
  }

  async function handleSendOtp() {
    const contact = contactType === "email" ? email.trim() : phone.trim();
    if (!contact) {
      setError(
        contactType === "email"
          ? "Enter your email first."
          : "Enter your 10-digit mobile number first."
      );
      return;
    }
    setOtpBusy(true);
    setError(null);
    setOtpVerifiedToken(null);
    try {
      const resp = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contact_type: contactType, contact }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.message || "Could not send OTP.");
      } else {
        setOtpToken(data.otp_token);
        setDemoOtpHint(
          `OTP sent to ${data.masked_contact} (Demo Code: ${data.demo_otp})`
        );
      }
    } catch {
      setError("Network error while sending OTP.");
    } finally {
      setOtpBusy(false);
    }
  }

  async function handleVerifyOtp() {
    if (!otpToken || otpInput.trim().length !== 6) {
      setError("Enter the 6-digit OTP.");
      return;
    }
    setOtpBusy(true);
    setError(null);
    try {
      const resp = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp_token: otpToken, code: otpInput.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.message || "Invalid OTP.");
      } else {
        setOtpVerifiedToken(data.verification_token);
        setDemoOtpHint(null);
      }
    } catch {
      setError("Network error while verifying OTP.");
    } finally {
      setOtpBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!otpVerifiedToken) {
      setError("Please verify your email or phone with the 6-digit OTP first.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contact_type: contactType,
          email: contactType === "email" ? email.trim() : undefined,
          phone: contactType === "phone" ? phone.trim() : undefined,
          verification_token: otpVerifiedToken,
          full_name: fullName,
          password,
          city,
          address,
          diet_type: dietType,
          allergens,
          default_budget: budget ? Number(budget) : null,
          spice_preference: spicePreference,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.message || "Could not create account.");
      } else {
        router.push("/chat");
        router.refresh();
      }
    } catch {
      setError("Network error during signup.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <div className="rounded-2xl border border-zinc-200 bg-white p-7 shadow-sm">
        <div className="flex items-center gap-2 text-orange-600 text-xs font-semibold">
          <Sparkles className="h-4 w-4" />
          Quick Verified Sign-Up
        </div>
        <h1 className="mt-1 text-xl font-bold text-zinc-900">
          Create your Twiggy Genie account
        </h1>
        <p className="mt-1 text-xs text-zinc-500">
          Sign up with your Email or Mobile Number (+91) and verify with a 6-digit OTP.
        </p>

        {/* Email | Phone Toggle */}
        <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-zinc-100 p-1">
          <button
            type="button"
            onClick={() => switchContactType("email")}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
              contactType === "email"
                ? "bg-white text-orange-700 shadow-xs"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <Mail className="h-3.5 w-3.5" />
            Email + OTP
          </button>
          <button
            type="button"
            onClick={() => switchContactType("phone")}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
              contactType === "phone"
                ? "bg-white text-orange-700 shadow-xs"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <Phone className="h-3.5 w-3.5" />
            Phone (+91) + OTP
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Contact + Send OTP */}
          <div className="space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5">
            <label className="block text-xs font-medium text-zinc-700">
              {contactType === "email" ? "Email Address" : "Mobile Number (+91)"}
            </label>
            <div className="flex gap-2">
              {contactType === "email" ? (
                <input
                  type="email"
                  required
                  disabled={Boolean(otpVerifiedToken)}
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm focus:border-orange-500 focus:outline-none disabled:bg-zinc-100"
                />
              ) : (
                <div className="flex flex-1 items-center rounded-xl border border-zinc-200 bg-white px-3 focus-within:border-orange-500">
                  <span className="pr-2 text-xs font-semibold text-zinc-500 border-r border-zinc-200">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    disabled={Boolean(otpVerifiedToken)}
                    autoComplete="tel-national"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    placeholder="9876543210"
                    className="w-full bg-transparent pl-2 py-2 text-sm focus:outline-none disabled:text-zinc-500"
                  />
                </div>
              )}

              {!otpVerifiedToken && (
                <button
                  type="button"
                  disabled={otpBusy}
                  onClick={handleSendOtp}
                  className="shrink-0 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {otpBusy ? "Sending..." : otpToken ? "Resend OTP" : "Send OTP"}
                </button>
              )}
            </div>

            {demoOtpHint && !otpVerifiedToken && (
              <p className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-[11px] font-medium text-orange-800">
                <ShieldCheck className="inline h-3.5 w-3.5 mr-1" />
                {demoOtpHint}
              </p>
            )}

            {otpToken && !otpVerifiedToken && (
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="Enter 6-digit OTP"
                  className="flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm tracking-widest font-mono focus:border-orange-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={otpBusy || otpInput.length !== 6}
                  onClick={handleVerifyOtp}
                  className="shrink-0 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  Verify OTP
                </button>
              </div>
            )}

            {otpVerifiedToken && (
              <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                {contactType === "email" ? "Email" : "Phone number"} verified via OTP!
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="full_name" className="block text-xs font-medium text-zinc-700">
                Full Name
              </label>
              <input
                id="full_name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Aarav Sharma"
                className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-medium text-zinc-700">
                Create Password (min 6 chars)
              </label>
              <input
                id="password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="city" className="block text-xs font-medium text-zinc-700">
                City
              </label>
              <select
                id="city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm bg-white focus:border-orange-500 focus:outline-none"
              >
                {SUPPORTED_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="address" className="block text-xs font-medium text-zinc-700">
                Delivery Address
              </label>
              <input
                id="address"
                type="text"
                autoComplete="street-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="12th Main, Indiranagar"
                className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="diet" className="block text-xs font-medium text-zinc-700">
                Diet Preference
              </label>
              <select
                id="diet"
                value={dietType}
                onChange={(e) => setDietType(e.target.value as DietType)}
                className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm bg-white focus:border-orange-500 focus:outline-none"
              >
                <option value="veg">Veg</option>
                <option value="jain">Jain</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="nonveg">Non-Veg</option>
              </select>
            </div>

            <div>
              <label htmlFor="budget" className="block text-xs font-medium text-zinc-700">
                Default Budget (₹)
              </label>
              <input
                id="budget"
                type="number"
                min={100}
                step={50}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="spice" className="block text-xs font-medium text-zinc-700">
                Spice Level
              </label>
              <select
                id="spice"
                value={spicePreference}
                onChange={(e) => setSpicePreference(e.target.value as SpiceLevel)}
                className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm bg-white focus:border-orange-500 focus:outline-none"
              >
                <option value="mild">Mild</option>
                <option value="medium">Medium</option>
                <option value="spicy">Spicy</option>
                <option value="extra_spicy">Extra Spicy</option>
              </select>
            </div>
          </div>

          <fieldset>
            <legend className="text-xs font-medium text-zinc-700">
              Allergies (We automatically skip dishes containing these)
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {COMMON_ALLERGENS.map((a) => {
                const selected = allergens.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAllergen(a)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      selected
                        ? "border-rose-400 bg-rose-50 text-rose-700"
                        : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100"
                    }`}
                  >
                    {selected ? "✕ " : "+ "}
                    {a.replace("_", " ")}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {error && (
            <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || !otpVerifiedToken}
            className="w-full rounded-xl bg-gradient-to-r from-orange-600 to-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-45"
          >
            {loading
              ? "Creating account..."
              : otpVerifiedToken
              ? "Create Account & Start Ordering"
              : "Verify OTP Above to Continue"}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-zinc-500">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-orange-600 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
