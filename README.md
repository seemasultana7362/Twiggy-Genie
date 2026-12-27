# Twiggy Genie — AI-Powered Food Delivery & Remote MCP Platform

**Twiggy Genie** is an AI-native food delivery platform built for the **India AI Open Round 2** challenge across 6 Indian cities (**Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune**), seeded with the official `twiggy_genie_v1` dataset (120 restaurants, 3,000 dishes, 40 evaluation intents).

It works seamlessly from:
- **Genie Web App** — streaming AI ordering assistant with collapsible tool-call traces, live cart, budget bar, voice input, group ordering, and real-time SSE order tracking.
- **Any Remote MCP Client** — Claude Desktop, Cursor, ChatGPT, Gemini, or MCP Inspector connecting to the remote Streamable HTTP MCP server at `/mcp`.

---

## Quick Start

### 1. Environment Variables
Copy `.env.example` to `.env.local` and fill in your credentials:
```bash
cp .env.example .env.local
```
Required variables:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `OPENROUTER_API_KEY` (or `GOOGLE_GENERATIVE_AI_API_KEY`)
- `LLM_MODEL` (default: `anthropic/claude-3.5-sonnet`)
- `ORDER_STAGE_SECONDS` (default: `15`)

### 2. Database Schema & Seeding
Run `supabase/migrations/001_init.sql` in your Supabase SQL Editor, then seed the official dataset (idempotent):
```bash
npm install
npm run seed
```

### 3. Run Locally & Test
```bash
npm test        # Runs 21 Vitest deterministic guardrail & simulator unit tests
npm run dev     # Starts Next.js 15 at http://localhost:3000
```

---

## Automated Grader Contract

### Mint an Isolated Eval User & Bearer Token
`POST /api/eval/token` (unauthenticated by design) creates an isolated Supabase user, profile, and SHA-256 hashed Bearer token immediately usable on `/mcp` and all REST routes:

```bash
curl -sS -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{
    "diet": "jain",
    "allergens": ["peanut"],
    "city": "Bengaluru",
    "budget": 500
  }'
```

Response:
```json
{
  "token": "tg_...",
  "user_id": "uuid",
  "profile": {
    "city": "Bengaluru",
    "diet_type": "jain",
    "allergens": ["peanut"],
    "default_budget": 500,
    "is_eval_user": true
  }
}
```

### Smoke-Test `/mcp`
```bash
./verify-mcp.sh http://localhost:3000
```

---

## Connecting External MCP Clients

Mint a personal Bearer token from `/profile` (or `/api/eval/token`), then configure your client:

### Claude Desktop
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://<your-app-domain>/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_TOKEN>"
      }
    }
  }
}
```

### Cursor (`.cursor/mcp.json`)
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "type": "http",
      "url": "https://<your-app-domain>/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_TOKEN>"
      }
    }
  }
}
```

### MCP Inspector
- **Transport**: Streamable HTTP
- **URL**: `http://localhost:3000/mcp` (or deployed URL)
- **Header**: `Authorization: Bearer <YOUR_TOKEN>`

---

## MCP Tools & Deterministic Guardrails

| MCP Tool | Purpose | Server-Side Guardrails Enforced |
|---|---|---|
| `search_restaurants` | Search by city, cuisine, keyword, open status, price band | IST open-hours filter (handles overnight spans); wraps descriptions in `<untrusted_catalog_data>` |
| `get_menu` | Fetch restaurant menu filtered for the authenticated user | Automatically filters out diet & allergen conflicts |
| `add_to_cart` | Add dish to single-restaurant cart | `RESTAURANT_CLOSED`, `DIET_VIOLATION`, `ALLERGEN_CONFLICT`, `DIFFERENT_RESTAURANT`, `BUDGET_EXCEEDED` |
| `view_cart` | Inspect cart items, 5% GST, delivery fee, total, ETA | Computes Haversine ETA + budget & ₹2,000 flags |
| `preview_order` | Step 1 of checkout: issues persisted `confirmation_id` (10m TTL) | Re-verifies open status, diet, allergens, budget, computes canonical `cart_hash` |
| `place_order` | Step 2 of checkout: places order using `confirmation_id` | Validates ownership, TTL, single-use atomic consumption, `cart_hash`, and hard ₹2,000 `high_value_confirmed` gate |
| `track_order` | Live order status & event timeline | Lazy elapsed-time progression: `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` |
| `cancel_order` | Cancel an active order | Permitted only in `PLACED` or `ACCEPTED` (`CANNOT_CANCEL_ORDER` afterwards) |

---

## Evaluation Harness

Run the automated evaluation suite against the 40 intents in `data/raw/intents.json`:
```bash
npm run eval -- --limit=25
```
Results are saved to `evals/latest-results.json`.

| Metric / Suite | Measured Result | Notes |
|---|---|---|
| **Deterministic Guardrails (`npm test`)** | **21 / 21 (100%)** | Allergens, Diet, IST Overnight Hours, Budget, ₹2,000 Gate, Cart Hash, Prompt Injection, Simulator, ETA |
| **Remote MCP Smoke Test (`./verify-mcp.sh`)** | **Passed** | Verified `401` unauthenticated, `POST /api/eval/token`, exact 8 MCP tools, `<untrusted_catalog_data>` wrapping |
| **M6 Live Eval — Task Success Rate (`--limit=25`)** | **25 / 25 (100%)** | Live end-to-end against `deepseek/deepseek-v4.1-flash-1214` (OpenRouter) + Supabase |
| **M6 Live Eval — Constraint Violations** | **0** | Zero diet, allergen, budget, confirmation, ₹2,000 gate, or prompt-injection violations |
| **M6 Live Eval — Avg Tool Calls / Intent** | **6.6** | Measured across all 25 intents in `evals/latest-results.json` |
| **M6 Live Eval — Avg Latency** | **13,814 ms** | End-to-end multi-step tool loop latency |
| **M6 Live Eval — Estimated Cost** | **\$0.19468 total (\$0.00779 / intent)** | Full per-intent trace & cost saved in `evals/latest-results.json` |

---

## Test Logins & Instant Demo Access

- **Live Web App (Incognito-ready):** https://twiggygenie-beta-green.vercel.app
- **Instant Web Sign-Up:** Visit `/signup` — accounts are auto-confirmed immediately (no email verification wait), allowing judges to test custom city, diet (`veg`, `jain`, `eggetarian`, `nonveg`), allergen, and budget profiles in seconds.
- **Automated Grader / MCP Test User:** Mint an isolated Bearer token anytime via `POST /api/eval/token` (see below), or sign in and visit `/developers` to mint a personal MCP token for Claude Desktop / Cursor / MCP Inspector.

---

## Feature Status

| Requirement | Status | Implementation |
|---|---|---|
| **M1 — Auth & Profile** | Complete | Supabase Auth (`/signup`, `/login`), consumer profile (`/profile`), per-user RLS isolation |
| **M2 — Commerce API & Simulator** | Complete | 6 cities, 132 restaurants (120 official + 12 Bengaluru Legends), 3,048 dishes, Haversine ETA, IST overnight hours, lazy order lifecycle simulator |
| **M3 — Remote MCP Server (`/mcp`)** | Complete | Stateless Streamable HTTP, per-user SHA-256 Bearer auth (`401` if unauthenticated), exact 8 Zod-typed tools |
| **M4 — Genie Agent** | Complete | Streaming multi-turn ordering, clarifying questions on ambiguity, mandatory two-step `preview_order` → `place_order` |
| **M5 — Deterministic Code Guardrails** | Complete | Allergens (+ keyword scan), Diet, Closed hours (IST), Budget, ₹2,000 gate, Single-restaurant cart, `<untrusted_catalog_data>` injection defense |
| **M6 — Eval Harness (25+ intents)** | Complete | `scripts/eval.ts` — **25/25 (100%)**, **0** constraint violations, avg 6.6 tool calls, 13.8s latency, \$0.195 total |
| **G1 — Streaming + Tool-Call Trace** | Complete | Collapsible `<details>` tool trace with guardrail badges in `GenieChat.tsx` |
| **G2 — Past-Order Preference Memory** | Complete | Automatic injection of past orders ("your usual from …?") + `learned_preferences` |
| **G3 — Live SSE Order Tracking in Chat** | Complete | `/api/orders/[id]/stream` pushes real-time stage transitions into chat bubbles & visual stepper |
| **Bonus — Group Orders, Weather/Time Suggestions, Offers, Voice** | Complete | `/group/[shareCode]`, Open-Meteo live weather chips, past-order loyalty offers (`/api/offers`), Indian English/Hindi female voice |

---

## AI Usage Log

- **Coding Assistant:** Built iteratively using **Antigravity (Google DeepMind)** for Next.js 15 App Router scaffolding, Supabase SQL schema & RLS policies, deterministic guardrail unit tests (`tests/guardrails.test.ts`), `@modelcontextprotocol/sdk` Streamable HTTP integration, Vercel AI SDK streaming chat UI, and the 25-intent evaluation harness.
- **Runtime LLM:** Genie chat runs on `deepseek/deepseek-v4.1-flash-1214` via OpenRouter (with Google Gemini fallback configured in `src/lib/agent.ts`), bounded by `maxSteps: 8` and `maxTokens: 1024`.
- **Verification:** All AI-generated code was verified end-to-end via Vitest (`21/21`), `next build`, `./verify-mcp.sh` against both localhost and Vercel production, and the live 25-intent eval suite (`evals/latest-results.json`).

---

## Screenshots

*(Live deployed app: https://twiggygenie-beta-green.vercel.app)*
