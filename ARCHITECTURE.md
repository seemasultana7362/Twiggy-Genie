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

## Architectural Walkthrough

### 1. Why Deterministic Server-Side Guardrails Instead of Prompt-Only Safety?
LLMs are probabilistic and vulnerable to multi-turn drift, user persuasion, and indirect prompt injections embedded inside restaurant descriptions (present verbatim in the `twiggy_genie_v1` dataset). Every safety-critical invariant in Twiggy Genie — allergen hard blocks (structured `allergens[]` + alias/keyword scanning), diet compatibility (`jain`, `veg`, `eggetarian`, `nonveg`), IST open-hours including overnight spans (`18:00-02:00`), single-restaurant cart integrity, budget caps, the hard ₹2,000 secondary confirmation gate, and server-issued `confirmation_id` tokens with canonical `cart_hash` verification — is enforced deterministically in `src/lib/guardrails.ts` and `src/lib/commerce.ts`. Even if an adversarial prompt or external MCP client attempts to call `add_to_cart` or `place_order` directly, the server rejects it with a typed `GuardrailError`.

### 2. How Two-Step Confirmation Prevents Unauthorized or Stale Orders
`place_order` can never be called with a guessed or client-invented ID:
1. `preview_order` re-runs every guardrail against the live database, computes a canonical SHA-256 `cart_hash` of the sorted cart items, generates a cryptographically random `cfm_` confirmation ID (`24` random bytes), and persists it in `order_confirmations` with a 10-minute `expires_at` and `user_id` binding.
2. `place_order` verifies that the `confirmation_id` exists, belongs to the authenticated user, has not expired, has not been consumed, and matches the current cart's canonical `cart_hash`. If the total exceeds ₹2,000, it also requires `high_value_confirmed: true`. Finally, it atomically updates `consumed_at` (`WHERE consumed_at IS NULL`) to prevent double-ordering or replay attacks.

### 3. How Stateless Streamable HTTP MCP & Lazy Order Simulation Work on Serverless
- **Remote MCP (`/mcp`)**: Uses `@modelcontextprotocol/sdk`'s `WebStandardStreamableHTTPServerTransport` in stateless JSON-response mode (`sessionIdGenerator: undefined, enableJsonResponse: true`) on `runtime = 'nodejs'`. Each request authenticates via `Authorization: Bearer <token>` (SHA-256 lookup in `api_tokens`), instantiates a user-scoped `McpServer` with the exact 8 tools, and closes cleanly after handling the request — avoiding sticky-session failures on Vercel.
- **Lazy Order Status Simulator**: Instead of fragile background cron jobs, `syncOrderStatus` computes the elapsed seconds since `orders.placed_at` divided by `ORDER_STAGE_SECONDS` (default `15s`) whenever `track_order`, `cancel_order`, or the SSE endpoint `/api/orders/[id]/stream` runs. Missing intermediate `order_events` are backfilled deterministically in Postgres, and SSE streams transitions live into the Genie chat timeline until `DELIVERED` or `CANCELLED`.
