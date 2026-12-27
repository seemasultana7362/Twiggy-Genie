import Link from "next/link";
import { Sparkles, ShieldCheck, Plug, Store, ArrowRight } from "lucide-react";
import { resolveAuthenticatedUser } from "@/lib/auth";
import { GenieChat } from "@/components/GenieChat";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const auth = await resolveAuthenticatedUser();

  if (auth) {
    return <GenieChat profile={auth.profile} />;
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
      <div className="rounded-3xl border border-zinc-200 bg-white p-8 sm:p-12 shadow-sm text-center space-y-6">
        <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3.5 py-1 text-xs font-semibold text-orange-700">
          <Sparkles className="h-3.5 w-3.5" />
          AI-Native Food Delivery across 6 Indian Cities
        </div>

        <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-zinc-900">
          Order smarter with{" "}
          <span className="bg-gradient-to-r from-orange-600 to-rose-600 bg-clip-text text-transparent">
            Twiggy Genie
          </span>
        </h1>

        <p className="mx-auto max-w-2xl text-sm sm:text-base text-zinc-600">
          Chat naturally in English or Hinglish, browse 120 restaurants and 3,000 dishes across
          Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, and Pune — backed by deterministic
          allergen, diet, budget, and two-step confirmation guardrails, plus a live remote MCP
          server at <code className="rounded bg-zinc-100 px-1.5 py-0.5 text-xs">/mcp</code>.
        </p>

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            href="/signup"
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-orange-700"
          >
            Create your food profile
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-6 py-3 text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
          >
            Sign in
          </Link>
          <Link
            href="/restaurants"
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-6 py-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-100"
          >
            <Store className="h-4 w-4" />
            Browse Restaurants
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 pt-8 text-left sm:grid-cols-3">
          <div className="rounded-2xl border border-zinc-100 bg-zinc-50/80 p-5">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            <h3 className="mt-3 text-sm font-bold text-zinc-900">
              Deterministic Safety Guardrails
            </h3>
            <p className="mt-1 text-xs text-zinc-600">
              Hard server-side blocks on allergens, Jain/Veg/Egg diets, closed restaurants (IST),
              budgets, and orders over ₹2,000.
            </p>
          </div>
          <div className="rounded-2xl border border-zinc-100 bg-zinc-50/80 p-5">
            <Plug className="h-5 w-5 text-orange-600" />
            <h3 className="mt-3 text-sm font-bold text-zinc-900">
              Remote Streamable HTTP MCP
            </h3>
            <p className="mt-1 text-xs text-zinc-600">
              Connect Claude Desktop, Cursor, ChatGPT, Gemini, or MCP Inspector directly to{" "}
              <code>/mcp</code> with your personal Bearer token.
            </p>
          </div>
          <div className="rounded-2xl border border-zinc-100 bg-zinc-50/80 p-5">
            <Sparkles className="h-5 w-5 text-rose-600" />
            <h3 className="mt-3 text-sm font-bold text-zinc-900">
              Live SSE Order Tracking
            </h3>
            <p className="mt-1 text-xs text-zinc-600">
              Watch orders progress from PLACED → ACCEPTED → PREPARING → OUT FOR DELIVERY →
              DELIVERED in real time inside chat.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
