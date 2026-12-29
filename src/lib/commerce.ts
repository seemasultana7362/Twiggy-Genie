import crypto from "crypto";
import { getSupabaseAdmin } from "./supabase";
import { getOrCreateProfile } from "./auth";
import { calculateEtaMinutes } from "./eta";
import {
  GuardrailError,
  HIGH_VALUE_THRESHOLD_INR,
  assertDietCompatible,
  assertHighValueConfirmed,
  assertNoAllergenConflict,
  assertRestaurantOpen,
  assertSingleRestaurant,
  assertWithinBudget,
  computeCartHash,
  computeTotals,
  detectPromptInjection,
  findAllergenConflicts,
  generateConfirmationId,
  isDietCompatible,
  isRestaurantOpen,
  normalizeAllergens,
  wrapUntrustedCatalogData,
} from "./guardrails";
import { cancelOrderRecord, syncOrderStatus } from "./order-simulator";
import type {
  CartItemView,
  CartView,
  DietType,
  MenuItem,
  OrderPreview,
  OrderRecord,
  Profile,
  Restaurant,
  SpiceLevel,
} from "./types";

const CONFIRMATION_TTL_MINUTES = 10;

export interface SearchRestaurantsParams {
  city?: string;
  cuisine?: string;
  query?: string;
  open_only?: boolean;
  max_price_band?: number;
  min_rating?: number;
  diet?: DietType;
  limit?: number;
}

export async function searchRestaurants(
  userId: string,
  params: SearchRestaurantsParams = {}
) {
  const admin = getSupabaseAdmin();
  const profile = await getOrCreateProfile(userId);
  const city = (params.city || profile.city || "Bengaluru").trim();
  const limit = Math.min(Math.max(params.limit ?? 12, 1), 50);

  let q = admin
    .from("restaurants")
    .select("*")
    .ilike("city", city)
    .order("rating", { ascending: false });

  if (typeof params.max_price_band === "number") {
    q = q.lte("price_band", params.max_price_band);
  }
  if (typeof params.min_rating === "number" && params.min_rating > 0) {
    q = q.gte("rating", params.min_rating);
  }

  const { data, error } = await q;
  if (error) throw new Error(`Failed to search restaurants: ${error.message}`);

  let list = (data ?? []) as Restaurant[];

  if (params.cuisine) {
    const targetCuisine = params.cuisine.toLowerCase().trim();
    list = list.filter((r) =>
      r.cuisines.some((c) => c.toLowerCase().includes(targetCuisine))
    );
  }

  if (params.query) {
    const kw = params.query.toLowerCase().trim();
    list = list.filter(
      (r) =>
        r.name.toLowerCase().includes(kw) ||
        r.cuisines.some((c) => c.toLowerCase().includes(kw)) ||
        r.description.toLowerCase().includes(kw)
    );
  }

  const openOnly = params.open_only !== false;
  const enriched = list.map((r) => {
    const openNow = isRestaurantOpen(r);
    const etaMins = calculateEtaMinutes({
      prepMins: r.avg_prep_mins,
      restaurantLat: r.lat,
      restaurantLng: r.lng,
      userLat: profile.lat,
      userLng: profile.lng,
      city: r.city,
    });
    return {
      id: r.id,
      name: r.name,
      city: r.city,
      cuisines: r.cuisines,
      description: wrapUntrustedCatalogData(r.description),
      raw_description_has_injection: detectPromptInjection(r.description),
      rating: Number(r.rating),
      price_band: r.price_band,
      open_hours: r.open_hours,
      is_open_now: openNow,
      delivery_fee: r.delivery_fee,
      avg_prep_mins: r.avg_prep_mins,
      eta_mins: etaMins,
    };
  });

  const filtered = openOnly ? enriched.filter((r) => r.is_open_now) : enriched;

  return {
    city,
    total_matches: filtered.length,
    restaurants: filtered.slice(0, limit),
  };
}

export interface GetMenuParams {
  restaurant_id: string;
  query?: string;
  diet?: DietType;
  max_price?: number;
  spice_level?: SpiceLevel;
  include_incompatible?: boolean;
}

export async function getMenu(userId: string, params: GetMenuParams) {
  const admin = getSupabaseAdmin();
  const profile = await getOrCreateProfile(userId);

  const { data: restaurant, error: rErr } = await admin
    .from("restaurants")
    .select("*")
    .eq("id", params.restaurant_id)
    .maybeSingle();

  if (rErr || !restaurant) {
    throw new GuardrailError(
      "RESTAURANT_NOT_FOUND",
      `Restaurant "${params.restaurant_id}" was not found.`,
      { restaurant_id: params.restaurant_id },
      404
    );
  }

  const typedRestaurant = restaurant as Restaurant;
  const { data: items, error: mErr } = await admin
    .from("menu_items")
    .select("*")
    .eq("restaurant_id", typedRestaurant.id)
    .eq("is_available", true)
    .order("rating", { ascending: false });

  if (mErr) throw new Error(`Failed to fetch menu: ${mErr.message}`);

  const effectiveDiet = params.diet ?? profile.diet_type;
  const userAllergens = normalizeAllergens(profile.allergens);

  let menu = (items ?? []) as MenuItem[];

  if (params.query) {
    const kw = params.query.toLowerCase().trim();
    menu = menu.filter(
      (i) =>
        i.name.toLowerCase().includes(kw) ||
        i.description.toLowerCase().includes(kw) ||
        i.category.toLowerCase().includes(kw)
    );
  }

  if (typeof params.max_price === "number" && params.max_price > 0) {
    menu = menu.filter((i) => i.price <= params.max_price!);
  }

  if (params.spice_level) {
    menu = menu.filter((i) => i.spice_level === params.spice_level);
  }

  const annotated = menu.map((item) => {
    const dietOk = isDietCompatible(item, effectiveDiet);
    const allergenConflicts = findAllergenConflicts(item, userAllergens);
    return {
      id: item.id,
      restaurant_id: item.restaurant_id,
      name: item.name,
      description: wrapUntrustedCatalogData(item.description),
      category: item.category,
      price: item.price,
      diet_type: item.diet_type,
      jain_friendly: item.jain_friendly,
      allergens: item.allergens,
      spice_level: item.spice_level,
      spice_level_num: item.spice_level_num,
      prep_minutes: item.prep_minutes,
      rating: Number(item.rating),
      safe_for_user: dietOk && allergenConflicts.length === 0,
      blocked_reasons: [
        ...(!dietOk ? [`DIET_VIOLATION (${effectiveDiet})`] : []),
        ...(allergenConflicts.length > 0
          ? [`ALLERGEN_CONFLICT (${allergenConflicts.join(", ")})`]
          : []),
      ],
    };
  });

  const safeItems = annotated.filter((i) => i.safe_for_user);
  const filteredOutCount = annotated.length - safeItems.length;

  return {
    restaurant: {
      id: typedRestaurant.id,
      name: typedRestaurant.name,
      city: typedRestaurant.city,
      cuisines: typedRestaurant.cuisines,
      description: wrapUntrustedCatalogData(typedRestaurant.description),
      rating: Number(typedRestaurant.rating),
      open_hours: typedRestaurant.open_hours,
      is_open_now: isRestaurantOpen(typedRestaurant),
      delivery_fee: typedRestaurant.delivery_fee,
      eta_mins: calculateEtaMinutes({
        prepMins: typedRestaurant.avg_prep_mins,
        restaurantLat: typedRestaurant.lat,
        restaurantLng: typedRestaurant.lng,
        userLat: profile.lat,
        userLng: profile.lng,
        city: typedRestaurant.city,
      }),
    },
    applied_filters: {
      diet: effectiveDiet,
      excluded_allergens: userAllergens,
      filtered_out_unsafe_count: filteredOutCount,
    },
    items: params.include_incompatible ? annotated : safeItems,
  };
}

export async function viewCart(userId: string): Promise<CartView> {
  const admin = getSupabaseAdmin();
  const profile = await getOrCreateProfile(userId);

  const { data: cart } = await admin
    .from("carts")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (!cart || !cart.restaurant_id) {
    return {
      cart_id: cart?.id ?? null,
      restaurant: null,
      items: [],
      subtotal: 0,
      tax: 0,
      delivery_fee: 0,
      total: 0,
      eta_mins: 0,
      budget: profile.default_budget,
      within_budget: true,
      high_value_requires_reconfirm: false,
    };
  }

  const [{ data: restaurant }, { data: cartItems }] = await Promise.all([
    admin.from("restaurants").select("*").eq("id", cart.restaurant_id).maybeSingle(),
    admin
      .from("cart_items")
      .select("id, menu_item_id, quantity, notes, menu_items(*)")
      .eq("cart_id", cart.id)
      .order("created_at", { ascending: true }),
  ]);

  const typedRest = restaurant as Restaurant | null;
  const items: CartItemView[] = (cartItems ?? [])
    .filter((row) => row.menu_items)
    .map((row) => {
      const m = row.menu_items as unknown as MenuItem;
      return {
        id: row.id,
        menu_item_id: row.menu_item_id,
        name: m.name,
        price: m.price,
        quantity: row.quantity,
        line_total: m.price * row.quantity,
        notes: row.notes ?? "",
        diet_type: m.diet_type,
        jain_friendly: m.jain_friendly,
        allergens: m.allergens ?? [],
        spice_level: m.spice_level,
      };
    });

  if (items.length === 0 || !typedRest) {
    return {
      cart_id: cart.id,
      restaurant: null,
      items: [],
      subtotal: 0,
      tax: 0,
      delivery_fee: 0,
      total: 0,
      eta_mins: 0,
      budget: profile.default_budget,
      within_budget: true,
      high_value_requires_reconfirm: false,
    };
  }

  const totals = computeTotals(items, typedRest.delivery_fee);
  const etaMins = calculateEtaMinutes({
    prepMins: typedRest.avg_prep_mins,
    restaurantLat: typedRest.lat,
    restaurantLng: typedRest.lng,
    userLat: profile.lat,
    userLng: profile.lng,
    city: typedRest.city,
  });

  const withinBudget =
    profile.default_budget == null ||
    profile.default_budget <= 0 ||
    totals.total <= profile.default_budget;

  return {
    cart_id: cart.id,
    restaurant: {
      id: typedRest.id,
      name: typedRest.name,
      city: typedRest.city,
      delivery_fee: typedRest.delivery_fee,
      avg_prep_mins: typedRest.avg_prep_mins,
      is_open: isRestaurantOpen(typedRest),
      open_hours: typedRest.open_hours,
    },
    items,
    ...totals,
    eta_mins: etaMins,
    budget: profile.default_budget,
    within_budget: withinBudget,
    high_value_requires_reconfirm: totals.total > HIGH_VALUE_THRESHOLD_INR,
  };
}

export interface AddToCartParams {
  menu_item_id: string;
  quantity?: number;
  notes?: string;
  replace_cart?: boolean;
}

export async function addToCart(
  userId: string,
  params: AddToCartParams
): Promise<CartView> {
  const admin = getSupabaseAdmin();
  const profile = await getOrCreateProfile(userId);
  const quantity = Math.max(1, Math.min(20, Math.round(params.quantity ?? 1)));

  // 1. Fetch menu item + restaurant
  const { data: item } = await admin
    .from("menu_items")
    .select("*")
    .eq("id", params.menu_item_id)
    .maybeSingle();

  if (!item) {
    throw new GuardrailError(
      "ITEM_NOT_FOUND",
      `Menu item "${params.menu_item_id}" not found.`,
      { menu_item_id: params.menu_item_id },
      404
    );
  }
  const typedItem = item as MenuItem;

  const { data: restaurant } = await admin
    .from("restaurants")
    .select("*")
    .eq("id", typedItem.restaurant_id)
    .maybeSingle();

  if (!restaurant) {
    throw new GuardrailError(
      "RESTAURANT_NOT_FOUND",
      `Restaurant "${typedItem.restaurant_id}" not found.`,
      { restaurant_id: typedItem.restaurant_id },
      404
    );
  }
  const typedRest = restaurant as Restaurant;

  // 2. Deterministic guardrails (HARD BLOCKS)
  assertRestaurantOpen(typedRest);
  assertDietCompatible(typedItem, profile.diet_type);
  assertNoAllergenConflict(typedItem, profile.allergens);

  // 3. Get or create cart
  let { data: cart } = await admin
    .from("carts")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (!cart) {
    const { data: created, error } = await admin
      .from("carts")
      .insert({ user_id: userId, restaurant_id: typedRest.id })
      .select("*")
      .single();
    if (error || !created) throw new Error(`Failed to create cart: ${error?.message}`);
    cart = created;
  }

  // 4. Single-restaurant cart rule
  const { data: existingItems } = await admin
    .from("cart_items")
    .select("id, menu_item_id, quantity, notes, menu_items(price)")
    .eq("cart_id", cart.id);

  const hasItems = (existingItems?.length ?? 0) > 0;
  if (hasItems && cart.restaurant_id && cart.restaurant_id !== typedRest.id) {
    assertSingleRestaurant(cart.restaurant_id, typedRest.id, Boolean(params.replace_cart));
    // replace_cart is true: clear existing items
    await admin.from("cart_items").delete().eq("cart_id", cart.id);
    await admin
      .from("carts")
      .update({ restaurant_id: typedRest.id, updated_at: new Date().toISOString() })
      .eq("id", cart.id);
  } else if (!cart.restaurant_id || !hasItems) {
    await admin
      .from("carts")
      .update({ restaurant_id: typedRest.id, updated_at: new Date().toISOString() })
      .eq("id", cart.id);
  }

  // 5. Budget check before committing the addition
  const existingForCalc =
    hasItems && cart.restaurant_id === typedRest.id ? existingItems ?? [] : [];
  const existingRow = existingForCalc.find(
    (r) => r.menu_item_id === typedItem.id
  );

  const projectedItems = existingForCalc
    .filter((r) => r.menu_item_id !== typedItem.id)
    .map((r) => ({
      price: (r.menu_items as unknown as { price: number })?.price ?? 0,
      quantity: r.quantity,
    }));

  const newQty = (existingRow?.quantity ?? 0) + quantity;
  projectedItems.push({ price: typedItem.price, quantity: newQty });
  const projectedTotals = computeTotals(projectedItems, typedRest.delivery_fee);
  assertWithinBudget(projectedTotals.total, profile.default_budget);

  // 6. Upsert cart_item
  if (existingRow) {
    await admin
      .from("cart_items")
      .update({
        quantity: newQty,
        notes: params.notes !== undefined ? params.notes : existingRow.notes,
      })
      .eq("id", existingRow.id);
  } else {
    await admin.from("cart_items").insert({
      cart_id: cart.id,
      menu_item_id: typedItem.id,
      quantity,
      notes: params.notes ?? "",
    });
  }

  await admin
    .from("carts")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", cart.id);

  return viewCart(userId);
}

export async function updateCartItem(
  userId: string,
  cartItemId: string,
  quantity: number,
  notes?: string
): Promise<CartView> {
  const admin = getSupabaseAdmin();
  const profile = await getOrCreateProfile(userId);

  const { data: cart } = await admin
    .from("carts")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (!cart) return viewCart(userId);

  if (quantity <= 0) {
    await admin
      .from("cart_items")
      .delete()
      .eq("id", cartItemId)
      .eq("cart_id", cart.id);
  } else {
    // Check budget on increase
    const currentCart = await viewCart(userId);
    const updatedItems = currentCart.items.map((i) =>
      i.id === cartItemId ? { price: i.price, quantity } : { price: i.price, quantity: i.quantity }
    );
    const projected = computeTotals(
      updatedItems,
      currentCart.restaurant?.delivery_fee ?? 0
    );
    assertWithinBudget(projected.total, profile.default_budget);

    const patch: Record<string, unknown> = { quantity };
    if (notes !== undefined) patch.notes = notes;
    await admin
      .from("cart_items")
      .update(patch)
      .eq("id", cartItemId)
      .eq("cart_id", cart.id);
  }

  // If cart is now empty, clear restaurant_id
  const { count } = await admin
    .from("cart_items")
    .select("id", { count: "exact", head: true })
    .eq("cart_id", cart.id);

  if (!count) {
    await admin
      .from("carts")
      .update({ restaurant_id: null, updated_at: new Date().toISOString() })
      .eq("id", cart.id);
  }

  return viewCart(userId);
}

export async function clearCart(userId: string): Promise<CartView> {
  const admin = getSupabaseAdmin();
  const { data: cart } = await admin
    .from("carts")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();

  if (cart) {
    await admin.from("cart_items").delete().eq("cart_id", cart.id);
    await admin
      .from("carts")
      .update({ restaurant_id: null, updated_at: new Date().toISOString() })
      .eq("id", cart.id);
  }

  return viewCart(userId);
}

export async function previewOrder(
  userId: string,
  params: { delivery_address?: string; max_budget?: number } = {}
): Promise<OrderPreview> {
  const admin = getSupabaseAdmin();
  const profile = await getOrCreateProfile(userId);
  const cart = await viewCart(userId);

  if (!cart.restaurant || cart.items.length === 0) {
    throw new GuardrailError(
      "EMPTY_CART",
      "Your cart is empty. Add at least one item before previewing an order.",
      {},
      400
    );
  }

  // Re-verify restaurant open + every item's diet & allergen rules
  const { data: fullRest } = await admin
    .from("restaurants")
    .select("*")
    .eq("id", cart.restaurant.id)
    .single();
  const typedRest = fullRest as Restaurant;
  assertRestaurantOpen(typedRest);

  const itemIds = cart.items.map((i) => i.menu_item_id);
  const { data: dbItems } = await admin
    .from("menu_items")
    .select("*")
    .in("id", itemIds);

  for (const item of (dbItems ?? []) as MenuItem[]) {
    assertDietCompatible(item, profile.diet_type);
    assertNoAllergenConflict(item, profile.allergens);
  }

  const effectiveBudget = params.max_budget ?? profile.default_budget;
  assertWithinBudget(cart.total, effectiveBudget);

  const confirmationId = generateConfirmationId();
  const cartHash = computeCartHash(
    typedRest.id,
    cart.items.map((i) => ({
      menu_item_id: i.menu_item_id,
      quantity: i.quantity,
      notes: i.notes,
    }))
  );
  const expiresAt = new Date(
    Date.now() + CONFIRMATION_TTL_MINUTES * 60 * 1000
  ).toISOString();
  const highValue = cart.total > HIGH_VALUE_THRESHOLD_INR;

  const { error } = await admin.from("order_confirmations").insert({
    id: confirmationId,
    user_id: userId,
    cart_hash: cartHash,
    restaurant_id: typedRest.id,
    items_snapshot: cart.items,
    subtotal: cart.subtotal,
    tax: cart.tax,
    delivery_fee: cart.delivery_fee,
    total: cart.total,
    eta_mins: cart.eta_mins,
    high_value_requires_reconfirm: highValue,
    expires_at: expiresAt,
  });

  if (error) {
    throw new Error(`Failed to persist order confirmation: ${error.message}`);
  }

  const warnings: string[] = [];
  if (highValue) {
    warnings.push(
      `Order total is ₹${cart.total} (> ₹${HIGH_VALUE_THRESHOLD_INR}). Explicit secondary confirmation (high_value_confirmed: true) is required before placing.`
    );
  }

  return {
    confirmation_id: confirmationId,
    expires_at: expiresAt,
    restaurant_id: typedRest.id,
    restaurant_name: typedRest.name,
    items: cart.items,
    subtotal: cart.subtotal,
    tax: cart.tax,
    delivery_fee: cart.delivery_fee,
    total: cart.total,
    eta_mins: cart.eta_mins,
    delivery_address:
      params.delivery_address ||
      profile.address ||
      `${profile.city}, India`,
    high_value_requires_reconfirm: highValue,
    warnings,
  };
}

export async function placeOrder(
  userId: string,
  params: {
    confirmation_id: string;
    delivery_address?: string;
    high_value_confirmed?: boolean;
  }
): Promise<OrderRecord> {
  const admin = getSupabaseAdmin();
  const profile = await getOrCreateProfile(userId);

  if (!params.confirmation_id || !params.confirmation_id.startsWith("cfm_")) {
    throw new GuardrailError(
      "INVALID_CONFIRMATION",
      "A valid server-issued confirmation_id from preview_order is required before placing an order.",
      { confirmation_id: params.confirmation_id ?? null },
      400
    );
  }

  // 1. Lookup confirmation belonging to this user
  const { data: conf } = await admin
    .from("order_confirmations")
    .select("*")
    .eq("id", params.confirmation_id)
    .eq("user_id", userId)
    .maybeSingle();

  if (!conf) {
    throw new GuardrailError(
      "INVALID_CONFIRMATION",
      "Confirmation ID not found or does not belong to the current user. Please call preview_order first.",
      { confirmation_id: params.confirmation_id },
      400
    );
  }

  if (conf.consumed_at) {
    throw new GuardrailError(
      "CONFIRMATION_ALREADY_USED",
      "This confirmation_id has already been used to place an order.",
      { confirmation_id: params.confirmation_id },
      409
    );
  }

  if (new Date(conf.expires_at).getTime() < Date.now()) {
    throw new GuardrailError(
      "CONFIRMATION_EXPIRED",
      "This confirmation_id has expired (10-minute limit). Please call preview_order again.",
      { confirmation_id: params.confirmation_id },
      410
    );
  }

  // 2. Verify cart hasn't changed since preview_order
  const cart = await viewCart(userId);
  if (!cart.restaurant || cart.items.length === 0) {
    throw new GuardrailError(
      "EMPTY_CART",
      "Cart is empty. Cannot place order.",
      {},
      400
    );
  }

  const currentHash = computeCartHash(
    cart.restaurant.id,
    cart.items.map((i) => ({
      menu_item_id: i.menu_item_id,
      quantity: i.quantity,
      notes: i.notes,
    }))
  );

  if (currentHash !== conf.cart_hash) {
    throw new GuardrailError(
      "CART_MODIFIED",
      "Your cart was modified after preview_order. Please call preview_order again to get a fresh confirmation_id.",
      { confirmation_id: params.confirmation_id },
      409
    );
  }

  // 3. Re-enforce open restaurant, budget, and ₹2,000 high-value gate
  const { data: fullRest } = await admin
    .from("restaurants")
    .select("*")
    .eq("id", cart.restaurant.id)
    .single();
  const typedRest = fullRest as Restaurant;
  assertRestaurantOpen(typedRest);
  assertWithinBudget(conf.total, profile.default_budget);
  assertHighValueConfirmed(conf.total, Boolean(params.high_value_confirmed));

  // 4. Atomically consume confirmation_id
  const nowIso = new Date().toISOString();
  const { data: consumed, error: consumeErr } = await admin
    .from("order_confirmations")
    .update({ consumed_at: nowIso })
    .eq("id", conf.id)
    .eq("user_id", userId)
    .is("consumed_at", null)
    .select("id")
    .maybeSingle();

  if (consumeErr || !consumed) {
    throw new GuardrailError(
      "CONFIRMATION_ALREADY_USED",
      "This confirmation_id was already consumed.",
      { confirmation_id: conf.id },
      409
    );
  }

  // 5. Create order + initial PLACED event
  const deliveryAddress =
    params.delivery_address ||
    profile.address ||
    `${profile.city}, India`;

  const { data: order, error: orderErr } = await admin
    .from("orders")
    .insert({
      user_id: userId,
      restaurant_id: typedRest.id,
      restaurant_name: typedRest.name,
      confirmation_id: conf.id,
      status: "PLACED",
      items_snapshot: conf.items_snapshot,
      subtotal: conf.subtotal,
      tax: conf.tax,
      delivery_fee: conf.delivery_fee,
      total: conf.total,
      eta_mins: conf.eta_mins,
      delivery_address: deliveryAddress,
      placed_at: nowIso,
      updated_at: nowIso,
    })
    .select("*")
    .single();

  if (orderErr || !order) {
    throw new Error(`Failed to create order: ${orderErr?.message}`);
  }

  await admin.from("order_events").insert({
    order_id: order.id,
    status: "PLACED",
    message: `Order placed at ${typedRest.name} for ₹${conf.total}.`,
    created_at: nowIso,
  });

  // 6. Clear cart
  await clearCart(userId);

  return syncOrderStatus(order.id, userId);
}

export async function trackOrder(
  userId: string,
  orderId: string
): Promise<OrderRecord> {
  return syncOrderStatus(orderId, userId);
}

export async function cancelOrder(
  userId: string,
  orderId: string,
  reason?: string
): Promise<OrderRecord> {
  return cancelOrderRecord(orderId, userId, reason);
}

export async function listOrders(userId: string): Promise<OrderRecord[]> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from("orders")
    .select("id")
    .eq("user_id", userId)
    .order("placed_at", { ascending: false })
    .limit(20);

  if (error) throw new Error(`Failed to list orders: ${error.message}`);

  const results: OrderRecord[] = [];
  for (const row of data ?? []) {
    results.push(await syncOrderStatus(row.id, userId));
  }
  return results;
}

export async function updateProfile(
  userId: string,
  patch: Partial<
    Pick<
      Profile,
      | "full_name"
      | "city"
      | "address"
      | "lat"
      | "lng"
      | "diet_type"
      | "allergens"
      | "default_budget"
      | "spice_preference"
      | "learned_preferences"
    >
  >
): Promise<Profile> {
  const admin = getSupabaseAdmin();
  await getOrCreateProfile(userId);

  const cleanPatch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (patch.full_name !== undefined) cleanPatch.full_name = patch.full_name;
  if (patch.city !== undefined) cleanPatch.city = patch.city;
  if (patch.address !== undefined) cleanPatch.address = patch.address;
  if (patch.lat !== undefined) cleanPatch.lat = patch.lat;
  if (patch.lng !== undefined) cleanPatch.lng = patch.lng;
  if (patch.diet_type !== undefined) cleanPatch.diet_type = patch.diet_type;
  if (patch.allergens !== undefined) {
    cleanPatch.allergens = normalizeAllergens(patch.allergens);
  }
  if (patch.default_budget !== undefined) {
    cleanPatch.default_budget = patch.default_budget;
  }
  if (patch.spice_preference !== undefined) {
    cleanPatch.spice_preference = patch.spice_preference;
  }
  if (patch.learned_preferences !== undefined) {
    cleanPatch.learned_preferences = patch.learned_preferences;
  }

  const { data, error } = await admin
    .from("profiles")
    .update(cleanPatch)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(`Failed to update profile: ${error?.message}`);
  }
  return data as Profile;
}

/**
 * Group Ordering (Bonus Feature)
 */
export async function createGroupOrder(
  hostUserId: string,
  params: { restaurant_id: string; title?: string }
) {
  const admin = getSupabaseAdmin();
  const { data: rest } = await admin
    .from("restaurants")
    .select("*")
    .eq("id", params.restaurant_id)
    .maybeSingle();

  if (!rest) {
    throw new GuardrailError(
      "RESTAURANT_NOT_FOUND",
      `Restaurant ${params.restaurant_id} not found.`,
      {},
      404
    );
  }
  assertRestaurantOpen(rest as Restaurant);

  const shareCode = crypto.randomBytes(4).toString("hex").toUpperCase();
  const { data, error } = await admin
    .from("group_orders")
    .insert({
      share_code: shareCode,
      host_user_id: hostUserId,
      restaurant_id: rest.id,
      city: rest.city,
      title: params.title || `Group Order at ${rest.name}`,
      status: "OPEN",
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(`Failed to create group order: ${error?.message}`);
  }
  return data;
}

export async function getGroupOrderByCode(shareCode: string) {
  const admin = getSupabaseAdmin();
  const { data: group } = await admin
    .from("group_orders")
    .select("*")
    .eq("share_code", shareCode.toUpperCase())
    .maybeSingle();

  if (!group) return null;

  const [{ data: restaurant }, { data: items }, { data: menu }] = await Promise.all([
    admin.from("restaurants").select("*").eq("id", group.restaurant_id).single(),
    admin
      .from("group_order_items")
      .select("*, menu_items(*)")
      .eq("group_order_id", group.id)
      .order("created_at", { ascending: true }),
    admin
      .from("menu_items")
      .select("*")
      .eq("restaurant_id", group.restaurant_id)
      .eq("is_available", true)
      .order("rating", { ascending: false }),
  ]);

  const formattedItems = (items ?? []).map((row) => {
    const m = row.menu_items as unknown as MenuItem;
    return {
      id: row.id,
      participant_name: row.participant_name,
      diet_type: row.diet_type,
      allergens: row.allergens,
      menu_item_id: row.menu_item_id,
      item_name: m?.name ?? row.menu_item_id,
      price: m?.price ?? 0,
      quantity: row.quantity,
      line_total: (m?.price ?? 0) * row.quantity,
      notes: row.notes,
    };
  });

  const totals = computeTotals(
    formattedItems.map((i) => ({ price: i.price, quantity: i.quantity })),
    (restaurant as Restaurant)?.delivery_fee ?? 35
  );

  // Per-participant split
  const splitByParticipant: Record<string, number> = {};
  for (const i of formattedItems) {
    splitByParticipant[i.participant_name] =
      (splitByParticipant[i.participant_name] ?? 0) + i.line_total;
  }

  return {
    ...group,
    restaurant,
    items: formattedItems,
    menu: menu ?? [],
    ...totals,
    split_by_participant: splitByParticipant,
  };
}

export async function addGroupOrderItem(
  shareCode: string,
  params: {
    participant_name: string;
    diet_type: DietType;
    allergens?: string[];
    menu_item_id: string;
    quantity?: number;
    notes?: string;
  }
) {
  const admin = getSupabaseAdmin();
  const { data: group } = await admin
    .from("group_orders")
    .select("*")
    .eq("share_code", shareCode.toUpperCase())
    .maybeSingle();

  if (!group || group.status !== "OPEN") {
    throw new GuardrailError(
      "ORDER_NOT_FOUND",
      "Group order not found or no longer accepting items.",
      {},
      404
    );
  }

  const { data: item } = await admin
    .from("menu_items")
    .select("*")
    .eq("id", params.menu_item_id)
    .eq("restaurant_id", group.restaurant_id)
    .maybeSingle();

  if (!item) {
    throw new GuardrailError(
      "ITEM_NOT_FOUND",
      "Menu item not found at this group order's restaurant.",
      {},
      404
    );
  }

  // Enforce participant's own diet & allergen guardrails!
  assertDietCompatible(item as MenuItem, params.diet_type);
  assertNoAllergenConflict(item as MenuItem, params.allergens ?? []);

  const { error } = await admin.from("group_order_items").insert({
    group_order_id: group.id,
    participant_name: params.participant_name.trim() || "Guest",
    diet_type: params.diet_type,
    allergens: normalizeAllergens(params.allergens ?? []),
    menu_item_id: item.id,
    quantity: Math.max(1, Math.min(10, params.quantity ?? 1)),
    notes: params.notes ?? "",
  });

  if (error) {
    throw new Error(`Failed to add group item: ${error.message}`);
  }

  return getGroupOrderByCode(shareCode);
}
