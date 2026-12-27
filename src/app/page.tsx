import Link from "next/link";
import { Zap, Heart, Gift, Store, ArrowRight } from "lucide-react";
import { resolveAuthenticatedUser } from "@/lib/auth";
import { GenieChat } from "@/components/GenieChat";

export const dynamic = "force-dynamic";

const FOOD_SHOWCASE = [
  {
    name: "Biryani",
    tag: "Meghana & Dum",
    emoji: "🍛",
    bg: "from-amber-100 via-orange-50 to-white",
    border: "border-orange-200/80",
    delay: "0s",
  },
  {
    name: "Ice Cream",
    tag: "Corner House DBC",
    emoji: "🍨",
    bg: "from-pink-100 via-rose-50 to-white",
    border: "border-rose-200/80",
    delay: "0.4s",
  },
  {
    name: "Chaats",
    tag: "VV Puram Special",
    emoji: "🥘",
    bg: "from-yellow-100 via-amber-50 to-white",
    border: "border-amber-200/80",
    delay: "0.8s",
  },
  {
    name: "Paneer",
    tag: "Smoky Tandoori",
    emoji: "🧆",
    bg: "from-orange-100 via-amber-50 to-white",
    border: "border-orange-200/80",
    delay: "1.2s",
  },
  {
    name: "Cakes",
    tag: "Warm Truffle",
    emoji: "🍰",
    bg: "from-fuchsia-100 via-pink-50 to-white",
    border: "border-pink-200/80",
    delay: "1.6s",
  },
  {
    name: "Filter Coffee",
    tag: "Brass Tumbler",
    emoji: "☕",
    bg: "from-stone-200 via-amber-50 to-white",
    border: "border-amber-200/80",
    delay: "2.0s",
  },
  {
    name: "Beverages",
    tag: "Thick Shakes",
    emoji: "🧋",
    bg: "from-sky-100 via-cyan-50 to-white",
    border: "border-sky-200/80",
    delay: "2.4s",
  },
  {
    name: "Benne Dosa",
    tag: "Crispy & Golden",
    emoji: "🥞",
    bg: "from-lime-100 via-emerald-50 to-white",
    border: "border-emerald-200/80",
    delay: "2.8s",
  },
];

export default async function HomePage() {
  const auth = await resolveAuthenticatedUser();

  if (auth) {
    return <GenieChat profile={auth.profile} />;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="overflow-hidden rounded-3xl border border-orange-100 bg-gradient-to-b from-orange-50/60 via-white to-white p-6 sm:p-12 shadow-sm text-center space-y-7">
        {/* 3D Animated Horizontal Food Carousel */}
        <div
          aria-label="Popular cravings"
          className="relative -mx-6 sm:-mx-12 overflow-hidden py-4"
        >
          {/* Soft left & right edge fades */}
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-white to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-white to-transparent" />

          <div className="animate-food-marquee gap-5 px-4">
            {[...FOOD_SHOWCASE, ...FOOD_SHOWCASE].map((item, idx) => (
              <Link
                key={`${item.name}-${idx}`}
                href="/restaurants"
                style={{ animationDelay: item.delay }}
                className={`food-card-3d flex w-36 shrink-0 flex-col items-center rounded-2xl border ${item.border} bg-gradient-to-b ${item.bg} px-4 py-4 text-center`}
              >
                <span className="food-emoji-3d text-5xl leading-none select-none">
                  {item.emoji}
                </span>
                <span className="mt-3 text-xs font-extrabold tracking-tight text-zinc-900">
                  {item.name}
                </span>
                <span className="mt-0.5 text-[10px] font-medium text-zinc-500">
                  {item.tag}
                </span>
              </Link>
            ))}
          </div>
        </div>

        {/* Hero Headline */}
        <div className="space-y-3">
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-zinc-900">
            Order smarter with{" "}
            <span className="bg-gradient-to-r from-orange-600 to-rose-600 bg-clip-text text-transparent">
              Twiggy Genie
            </span>
          </h1>

          <p className="mx-auto max-w-2xl text-sm sm:text-base text-zinc-600">
            Craving Meghana&apos;s Biryani, Vidyarthi Bhavan&apos;s Benne Dosa, street chaats,
            or a midnight Death By Chocolate? Just chat or speak in English or Hinglish —
            we match your taste, diet, allergies, and budget effortlessly.
          </p>
        </div>

        {/* Primary CTAs */}
        <div className="flex flex-wrap justify-center gap-3 pt-1">
          <Link
            href="/signup"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-rose-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:opacity-95 transition-opacity"
          >
            Start Ordering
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
            className="inline-flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-6 py-3 text-sm font-semibold text-orange-700 hover:bg-orange-100"
          >
            <Store className="h-4 w-4" />
            Explore Restaurants
          </Link>
        </div>

        {/* Zomato / Blinkit Style Consumer Feature Cards */}
        <div className="grid grid-cols-1 gap-4 pt-6 text-left sm:grid-cols-3">
          <div className="rounded-2xl border border-orange-100 bg-orange-50/40 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
              <Zap className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-zinc-900">
              Hot &amp; Fresh Until 3 AM
            </h3>
            <p className="mt-1 text-xs text-zinc-600">
              From iconic heritage tiffins to late-night biryani &amp; desserts — track every
              order live from kitchen to doorstep.
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-100 bg-emerald-50/40 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
              <Heart className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-zinc-900">
              Made Just for Your Taste
            </h3>
            <p className="mt-1 text-xs text-zinc-600">
              Veg, Jain, Egg, or Non-Veg — Genie remembers your favourites, automatically skips
              your allergens, and keeps every order within budget.
            </p>
          </div>

          <div className="rounded-2xl border border-rose-100 bg-rose-50/40 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
              <Gift className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-zinc-900">
              Group Carts &amp; Exclusive Offers
            </h3>
            <p className="mt-1 text-xs text-zinc-600">
              Share a group link so friends can add their own picks, split bills automatically,
              and unlock personalised discounts on your usuals.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
