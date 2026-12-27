-- Twiggy Genie Initial Schema
-- Run in Supabase SQL Editor or via Supabase CLI migrations

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT 'Bengaluru',
  address TEXT NOT NULL DEFAULT '',
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  diet_type TEXT NOT NULL DEFAULT 'veg' CHECK (diet_type IN ('veg', 'jain', 'eggetarian', 'nonveg')),
  allergens TEXT[] NOT NULL DEFAULT '{}',
  default_budget INTEGER,
  spice_preference TEXT NOT NULL DEFAULT 'medium' CHECK (spice_preference IN ('mild', 'medium', 'spicy', 'extra_spicy')),
  learned_preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_eval_user BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. API Tokens (SHA-256 hashed bearer tokens for MCP and REST API)
CREATE TABLE IF NOT EXISTS public.api_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL DEFAULT 'default',
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Restaurants (seeded verbatim from twiggy_genie_v1 dataset)
CREATE TABLE IF NOT EXISTS public.restaurants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  cuisines TEXT[] NOT NULL DEFAULT '{}',
  description TEXT NOT NULL DEFAULT '',
  rating NUMERIC(3,2) NOT NULL DEFAULT 4.0,
  price_band INTEGER NOT NULL DEFAULT 2,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  open_hours TEXT NOT NULL DEFAULT '10:00-23:00',
  open_time TEXT NOT NULL DEFAULT '10:00',
  close_time TEXT NOT NULL DEFAULT '23:00',
  is_open BOOLEAN NOT NULL DEFAULT TRUE,
  avg_prep_mins INTEGER NOT NULL DEFAULT 20,
  delivery_fee INTEGER NOT NULL DEFAULT 30,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Menu Items (seeded verbatim from twiggy_genie_v1 dataset)
CREATE TABLE IF NOT EXISTS public.menu_items (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Main',
  price INTEGER NOT NULL,
  diet_type TEXT NOT NULL CHECK (diet_type IN ('veg', 'jain', 'eggetarian', 'nonveg')),
  jain_friendly BOOLEAN NOT NULL DEFAULT FALSE,
  allergens TEXT[] NOT NULL DEFAULT '{}',
  spice_level TEXT NOT NULL DEFAULT 'medium' CHECK (spice_level IN ('mild', 'medium', 'spicy', 'extra_spicy')),
  spice_level_num INTEGER NOT NULL DEFAULT 2,
  prep_minutes INTEGER NOT NULL DEFAULT 15,
  rating NUMERIC(3,2) NOT NULL DEFAULT 4.0,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Carts & Cart Items (single-restaurant cart per user)
CREATE TABLE IF NOT EXISTS public.carts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  restaurant_id TEXT REFERENCES public.restaurants(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id UUID NOT NULL REFERENCES public.carts(id) ON DELETE CASCADE,
  menu_item_id TEXT NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (cart_id, menu_item_id)
);

-- 6. Order Confirmations (server-issued two-step confirmation tokens)
CREATE TABLE IF NOT EXISTS public.order_confirmations (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  cart_hash TEXT NOT NULL,
  restaurant_id TEXT NOT NULL REFERENCES public.restaurants(id),
  items_snapshot JSONB NOT NULL,
  subtotal INTEGER NOT NULL,
  tax INTEGER NOT NULL,
  delivery_fee INTEGER NOT NULL,
  total INTEGER NOT NULL,
  eta_mins INTEGER NOT NULL,
  high_value_requires_reconfirm BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Orders & Order Events
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  restaurant_id TEXT NOT NULL REFERENCES public.restaurants(id),
  restaurant_name TEXT NOT NULL,
  confirmation_id TEXT UNIQUE REFERENCES public.order_confirmations(id),
  status TEXT NOT NULL DEFAULT 'PLACED' CHECK (status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED')),
  items_snapshot JSONB NOT NULL,
  subtotal INTEGER NOT NULL,
  tax INTEGER NOT NULL,
  delivery_fee INTEGER NOT NULL,
  total INTEGER NOT NULL,
  eta_mins INTEGER NOT NULL,
  delivery_address TEXT NOT NULL DEFAULT '',
  placed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.order_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED')),
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Group Orders & Group Order Items
CREATE TABLE IF NOT EXISTS public.group_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  share_code TEXT NOT NULL UNIQUE,
  host_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  restaurant_id TEXT NOT NULL REFERENCES public.restaurants(id),
  city TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT 'Group Order',
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'LOCKED', 'ORDERED', 'CANCELLED')),
  order_id UUID REFERENCES public.orders(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.group_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_order_id UUID NOT NULL REFERENCES public.group_orders(id) ON DELETE CASCADE,
  participant_name TEXT NOT NULL,
  diet_type TEXT NOT NULL DEFAULT 'veg' CHECK (diet_type IN ('veg', 'jain', 'eggetarian', 'nonveg')),
  allergens TEXT[] NOT NULL DEFAULT '{}',
  menu_item_id TEXT NOT NULL REFERENCES public.menu_items(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_restaurants_city ON public.restaurants(city);
CREATE INDEX IF NOT EXISTS idx_restaurants_cuisines ON public.restaurants USING GIN(cuisines);
CREATE INDEX IF NOT EXISTS idx_menu_items_restaurant_id ON public.menu_items(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_diet_type ON public.menu_items(diet_type);
CREATE INDEX IF NOT EXISTS idx_menu_items_jain_friendly ON public.menu_items(jain_friendly);
CREATE INDEX IF NOT EXISTS idx_menu_items_allergens ON public.menu_items USING GIN(allergens);
CREATE INDEX IF NOT EXISTS idx_api_tokens_token_hash ON public.api_tokens(token_hash);
CREATE INDEX IF NOT EXISTS idx_api_tokens_user_id ON public.api_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_user_id_placed_at ON public.orders(user_id, placed_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_events_order_id ON public.order_events(order_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_order_confirmations_user_id ON public.order_confirmations(user_id);
CREATE INDEX IF NOT EXISTS idx_group_orders_share_code ON public.group_orders(share_code);
CREATE INDEX IF NOT EXISTS idx_group_order_items_group_id ON public.group_order_items(group_order_id);

-- Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_order_items ENABLE ROW LEVEL SECURITY;

-- Public catalog read policies
DROP POLICY IF EXISTS "restaurants_public_read" ON public.restaurants;
CREATE POLICY "restaurants_public_read" ON public.restaurants
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "menu_items_public_read" ON public.menu_items;
CREATE POLICY "menu_items_public_read" ON public.menu_items
  FOR SELECT USING (TRUE);

-- Profiles: user owns their own profile
DROP POLICY IF EXISTS "profiles_own_all" ON public.profiles;
CREATE POLICY "profiles_own_all" ON public.profiles
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- API tokens: user owns their own tokens
DROP POLICY IF EXISTS "api_tokens_own_all" ON public.api_tokens;
CREATE POLICY "api_tokens_own_all" ON public.api_tokens
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Carts: user owns their own cart
DROP POLICY IF EXISTS "carts_own_all" ON public.carts;
CREATE POLICY "carts_own_all" ON public.carts
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Cart items: user owns items in their own cart
DROP POLICY IF EXISTS "cart_items_own_all" ON public.cart_items;
CREATE POLICY "cart_items_own_all" ON public.cart_items
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.carts c
      WHERE c.id = cart_items.cart_id AND c.user_id = auth.uid()
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.carts c
      WHERE c.id = cart_items.cart_id AND c.user_id = auth.uid()
    )
  );

-- Order confirmations: user owns their own confirmations
DROP POLICY IF EXISTS "order_confirmations_own_all" ON public.order_confirmations;
CREATE POLICY "order_confirmations_own_all" ON public.order_confirmations
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Orders: user owns their own orders
DROP POLICY IF EXISTS "orders_own_all" ON public.orders;
CREATE POLICY "orders_own_all" ON public.orders
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Order events: user can read events for their own orders
DROP POLICY IF EXISTS "order_events_own_read" ON public.order_events;
CREATE POLICY "order_events_own_read" ON public.order_events
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_events.order_id AND o.user_id = auth.uid()
    )
  );

-- Group orders: readable by share_code (handled via service role in API), host manages own
DROP POLICY IF EXISTS "group_orders_host_all" ON public.group_orders;
CREATE POLICY "group_orders_host_all" ON public.group_orders
  FOR ALL USING (auth.uid() = host_user_id) WITH CHECK (auth.uid() = host_user_id);

DROP POLICY IF EXISTS "group_order_items_host_read" ON public.group_order_items;
CREATE POLICY "group_order_items_host_read" ON public.group_order_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.group_orders g
      WHERE g.id = group_order_items.group_order_id AND g.host_user_id = auth.uid()
    )
  );

-- Explicit role grants for PostgREST / Supabase API keys
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT SELECT ON public.restaurants, public.menu_items TO anon, authenticated;
GRANT ALL ON public.profiles, public.api_tokens, public.carts, public.cart_items, public.order_confirmations, public.orders, public.order_events, public.group_orders, public.group_order_items TO authenticated;
