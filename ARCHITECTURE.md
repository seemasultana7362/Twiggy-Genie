# Twiggy Genie — System Architecture

## High-Level Architecture

```
+-----------------------------------+       +--------------------------------------+
|       Genie Web App (Next.js)     |       |   External MCP Clients               |
|  - / (Streaming Chat + Cart + SSE)|       |   (Claude Desktop, Cursor, ChatGPT,  |
|  - /restaurants, /profile, /group |       |    Gemini, MCP Inspector, Grader)    |
+-----------------+-----------------+       +------------------+-------------------+
                  |                                            |
        Cookie Auth + /api/chat                     Authorization: Bearer <token>
                  |                                            |
                  v                                            v
+-----------------------------------+       +--------------------------------------+
|  Genie Agent (Vercel AI SDK)      |       |  Remote MCP Server (/mcp)            |
|  - OpenRouter / Gemini            |       |  - WebStandardStreamableHTTP         |
|  - Instruction Hierarchy          |       |  - Exact 8 Zod-typed tools           |
|  - Tool-Call Trace Streaming      |       |  - Stateless Node.js runtime         |
+-----------------+-----------------+       +------------------+-------------------+
                  |                                            |
                  +--------------------+-----------------------+
                                       |
                                       v
                  +--------------------------------------------+
                  |   Shared Commerce & Guardrail Engine       |
                  |   (src/lib/commerce.ts, guardrails.ts,     |
                  |    auth.ts, eta.ts, order-simulator.ts)    |
                  |   - Allergen + Diet Hard Blocks            |
                  |   - IST Open-Hours (incl. overnight)       |
                  |   - Budget + Hard ₹2,000 Gate              |
                  |   - Server-Issued confirmation_id & hash   |
                  |   - Prompt Injection Wrapping              |
                  +--------------------+-----------------------+
                                       |
                                       v
                  +--------------------------------------------+
                  |   Supabase (Postgres + Auth + RLS)         |
                  |   - profiles, api_tokens                   |
                  |   - restaurants (120), menu_items (3,000)  |
                  |   - carts, cart_items, order_confirmations |
                  |   - orders, order_events, group_orders     |
                  +--------------------------------------------+
```

---

## Data Model (Supabase Postgres + RLS)

All 11 tables live in `supabase/migrations/001_init.sql` with Row Level Security enabled (`auth.uid() = user_id` on user-owned tables; public `SELECT` on catalog tables):

| Table | Primary Key | Purpose & Key Relations |
|---|---|---|
| `profiles` | `user_id` (FK `auth.users`) | City, address, `lat`/`lng`, `diet_type`, `allergens[]`, `default_budget`, `spice_preference`, `learned_preferences` (JSONB), `is_eval_user` |
| `api_tokens` | `id` (UUID) | Per-user Bearer tokens stored exclusively as `token_hash` (SHA-256), with `label`, `last_used_at`, `revoked_at` |
| `restaurants` | `id` (`R001`–`R120`, `BLR01`–`BLR12`) | City, `cuisines[]`, verbatim `description` (preserving prompt injections), `rating`, `price_band`, `lat`/`lng`, `open_hours`/`open_time`/`close_time`, `is_open`, `avg_prep_mins`, `delivery_fee` |
| `menu_items` | `id` (`D0001`–`D3000`, `DBLR01`–`DBLR48`) | FK `restaurant_id`, `price`, `diet_type`, `jain_friendly`, `allergens[]` (GIN-indexed), `spice_level`, `prep_minutes`, `rating` |
| `carts` & `cart_items` | `id` (UUID) | One active single-restaurant cart per user (`UNIQUE (user_id)` on `carts`, `UNIQUE (cart_id, menu_item_id)` on `cart_items`) |
| `order_confirmations` | `id` (`cfm_` + 48 hex chars) | Server-issued two-step checkout tokens bound to `user_id`, canonical `cart_hash`, `items_snapshot`, `total`, `high_value_requires_reconfirm`, `expires_at` (10m TTL), `consumed_at` |
| `orders` & `order_events` | `id` (UUID) | Immutable order snapshots with `status` enum (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`, or `CANCELLED`) and timestamped event timeline |
| `group_orders` & `group_order_items` | `id` (UUID) / `share_code` | Shareable group ordering sessions enforcing each participant's own `diet_type` & `allergens[]` |

---

## Architectural Walkthrough & Key Trade-Offs

### 1. Deterministic Server-Side Guardrails vs. Prompt-Only Safety (Trade-off)
- **Choice:** Enforce every safety rule deterministically in `src/lib/guardrails.ts` and `src/lib/commerce.ts` rather than trusting LLM instructions alone.
- **Why:** LLMs are probabilistic and vulnerable to multi-turn drift and indirect prompt injections embedded inside restaurant descriptions (kept verbatim from `twiggy_genie_v1`). Even if an adversarial prompt or external MCP client calls `add_to_cart` or `place_order` directly, the server blocks it with a typed `GuardrailError` (`ALLERGEN_CONFLICT`, `DIET_VIOLATION`, `RESTAURANT_CLOSED`, `BUDGET_EXCEEDED`, `HIGH_VALUE_CONFIRMATION_REQUIRED`, `DIFFERENT_RESTAURANT`).
- **Trade-off:** Slightly higher DB read overhead per mutation (re-fetching profile + item + restaurant) in exchange for **0** constraint violations across 25/25 live evals and 21/21 unit tests.

### 2. Server-Issued Two-Step Confirmation (`preview_order` → `place_order`)
- **Choice:** `place_order` requires a server-persisted `cfm_` confirmation ID bound to `user_id`, a 10-minute TTL, and a canonical SHA-256 `cart_hash`, consumed atomically (`WHERE consumed_at IS NULL`).
- **Trade-off:** Requires an extra round-trip before checkout, eliminating guessed IDs, stale carts, replay/double-ordering, and accidental > ₹2,000 charges.

### 3. Stateless Streamable HTTP MCP & Lazy Order Simulation on Serverless (Trade-offs)
- **Stateless MCP (`/mcp`):** Uses `@modelcontextprotocol/sdk`'s `WebStandardStreamableHTTPServerTransport` in stateless JSON-response mode (`sessionIdGenerator: undefined, enableJsonResponse: true`) on `runtime = 'nodejs'`. **Trade-off:** Avoids sticky-session failures on Vercel serverless functions at the cost of instantiating a lightweight per-request `McpServer` bound to the Bearer-authenticated user.
- **Lazy Order Status Simulator:** Instead of background cron jobs or queues, `syncOrderStatus` computes elapsed seconds since `orders.placed_at` divided by `ORDER_STAGE_SECONDS` (`15s`) whenever `track_order`, `cancel_order`, or the SSE stream `/api/orders/[id]/stream` runs, backfilling missing `order_events` deterministically. **Trade-off:** Zero idle compute cost and instant serverless scalability, while still delivering real-time SSE status pushes into chat.
