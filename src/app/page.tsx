import Link from "next/link";
import { Zap, Heart, Gift, Store, ArrowRight, Sparkles } from "lucide-react";
import { resolveAuthenticatedUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const FOOD_SHOWCASE = [
  {
    name: "Biryani",
    tag: "Meghana & Dum",
    image:
      "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=400&q=80",
    delay: "0s",
  },
  {
    name: "Ice Cream",
    tag: "Corner House DBC",
    image:
      "https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=400&q=80",
    delay: "0.4s",
  },
  {
    name: "Chaats",
    tag: "VV Puram Special",
    image:
      "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=400&q=80",
    delay: "0.8s",
  },
  {
    name: "Paneer",
    tag: "Smoky Tandoori",
    image:
      "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=400&q=80",
    delay: "1.2s",
  },
  {
    name: "Cakes",
    tag: "Warm Truffle",
    image:
      "https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=400&q=80",
    delay: "1.6s",
  },
  {
    name: "Filter Coffee",
    tag: "Brass Tumbler",
    image:
      "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=400&q=80",
    delay: "2.0s",
  },
  {
    name: "Beverages",
    tag: "Thick Shakes",
    image:
      "https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=400&q=80",
    delay: "2.4s",
  },
  {
    name: "Benne Dosa",
    tag: "Crispy & Golden",
    image:
      "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=400&q=80",
    delay: "2.8s",
  },
];

export default async function HomePage() {
  const auth = await resolveAuthenticatedUser();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="overflow-hidden rounded-3xl border border-orange-100 bg-gradient-to-b from-orange-50/60 via-white to-white p-6 sm:p-12 shadow-sm text-center space-y-7">
        {/* 3D Animated Horizontal Real-Food Showcase */}
        <div
          aria-label="Popular cravings"
          className="relative -mx-6 sm:-mx-12 overflow-hidden py-5"
        >
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-white to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-white to-transparent" />

          <div className="animate-food-marquee gap-5 px-4">
            {[...FOOD_SHOWCASE, ...FOOD_SHOWCASE].map((item, idx) => (
              <Link
                key={`${item.name}-${idx}`}
                href={auth ? "/chat" : "/restaurants"}
                style={{ animationDelay: item.delay }}
                className="food-card-3d group flex w-40 shrink-0 flex-col overflow-hidden rounded-2xl border border-orange-100 bg-white text-center"
              >
                <div className="relative h-28 w-full overflow-hidden bg-orange-50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.image}
                    alt={item.name}
                    loading="eager"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent" />
                </div>
                <div className="px-3 py-2.5">
                  <span className="block text-xs font-extrabold tracking-tight text-zinc-900">
                    {item.name}
                  </span>
                  <span className="mt-0.5 block text-[10px] font-medium text-zinc-500">
                    {item.tag}
                  </span>
                </div>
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
          {auth ? (
            <>
              <Link
                href="/chat"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-rose-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:opacity-95 transition-opacity"
              >
                <Sparkles className="h-4 w-4" />
                Open Genie Chat
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/restaurants"
                className="inline-flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-6 py-3 text-sm font-semibold text-orange-700 hover:bg-orange-100"
              >
                <Store className="h-4 w-4" />
                Explore Restaurants
              </Link>
            </>
          ) : (
            <>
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
            </>
          )}
        </div>

        {/* Zomato / Blinkit Style Consumer Feature Cards */}
        <div className="grid grid-cols-1 gap-4 pt-6 text-left sm:grid-cols-3">
          <div className="rounded-2xl border border-orange-100 bg-orange-50/40 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
              <Zap className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-zinc-900">
              Hot &amp; Fresh Until 12 AM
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
