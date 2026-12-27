import { NextRequest, NextResponse } from "next/server";
import { resolveAuthenticatedUser } from "@/lib/auth";
import { listOrders } from "@/lib/commerce";

export interface PersonalizedOffer {
  id: string;
  code: string;
  badge: string;
  title: string;
  subtitle: string;
  prompt: string;
}

export async function GET(req: NextRequest) {
  const auth = await resolveAuthenticatedUser(req);
  const city = auth?.profile.city || "Bengaluru";
  const diet = auth?.profile.diet_type || "veg";
  const budget = auth?.profile.default_budget || 600;

  const orders = auth ? await listOrders(auth.userId).catch(() => []) : [];
  const offers: PersonalizedOffer[] = [];

  if (orders.length > 0) {
    // Find most frequently ordered restaurant & dish from order history
    const restMap = new Map<string, { name: string; count: number; totalSpent: number }>();
    const dishCounts = new Map<string, number>();

    for (const o of orders) {
      const r = restMap.get(o.restaurant_id) ?? {
        name: o.restaurant_name,
        count: 0,
        totalSpent: 0,
      };
      r.count += 1;
      r.totalSpent += o.total;
      restMap.set(o.restaurant_id, r);

      for (const item of o.items_snapshot ?? []) {
        dishCounts.set(item.name, (dishCounts.get(item.name) ?? 0) + item.quantity);
      }
    }

    const topRest = Array.from(restMap.values()).sort((a, b) => b.count - a.count)[0];
    const topDish = Array.from(dishCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];

    if (topRest) {
      offers.push({
        id: "loyalty-usual",
        code: "USUAL20",
        badge: "Based on Your Orders",
        title: `20% OFF at ${topRest.name}`,
        subtitle: `You've ordered ${topRest.count}x from here — enjoy up to ₹120 off your usual!`,
        prompt: `Order my usual from ${topRest.name} under ₹${budget}`,
      });
    }

    if (topDish) {
      offers.push({
        id: "fav-dish",
        code: "FAV100",
        badge: "Top Craving Deal",
        title: `Flat ₹100 OFF on ${topDish}`,
        subtitle: "Unlocked from your order history — valid on orders above ₹299.",
        prompt: `I want to reorder ${topDish} in ${city}`,
      });
    }
  } else {
    offers.push({
      id: "welcome-first",
      code: "GENIE50",
      badge: "First Order Gift",
      title: "50% OFF (up to ₹150) + Free Delivery",
      subtitle: `Welcome to Twiggy Genie! Try Bengaluru's best ${diet} spots tonight.`,
      prompt: `Recommend an iconic ${diet} meal from Bengaluru Legends like Vidyarthi Bhavan, MTR, or Meghana Foods under ₹${budget}`,
    });
  }

  // Always include iconic Bengaluru Legends spotlight offer
  offers.push({
    id: "blr-legends",
    code: "BLRLEGEND",
    badge: "Bengaluru Icons",
    title: "Free Delivery on Bengaluru Legends",
    subtitle: "Meghana Foods, Vidyarthi Bhavan, CTR, Rameshwaram Cafe, Corner House DBC & more!",
    prompt:
      diet === "nonveg"
        ? `Order Meghana Special Boneless Chicken Biryani or Empire Ghee Rice Kebab combo in Bengaluru`
        : `Show me iconic Bengaluru Legends like Vidyarthi Bhavan Benne Dosa, Rameshwaram Ghee Podi Idli, or Corner House DBC`,
  });

  offers.push({
    id: "sweet-treat",
    code: "DBC25",
    badge: "Dessert Special",
    title: "25% OFF Corner House & VV Puram",
    subtitle: "Craving Death By Chocolate (DBC) or Hot Obbattu? Treat yourself!",
    prompt: `Order a dessert from Corner House Ice Creams or VV Puram Food Street in Bengaluru`,
  });

  return NextResponse.json({
    order_count: orders.length,
    offers: offers.slice(0, 3),
  });
}
