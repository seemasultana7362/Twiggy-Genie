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

| Suite | Status | Notes |
|---|---|---|
| Deterministic Guardrails (`npm test`) | **21 / 21 (100%)** | Allergens, Diet, IST Overnight Hours, Budget, ₹2,000 Gate, Cart Hash, Prompt Injection, Simulator, ETA |
| Remote MCP Smoke Test (`./verify-mcp.sh`) | **Passed** | Verified `401` unauthenticated, `POST /api/eval/token`, exact 8 MCP tools, `<untrusted_catalog_data>` wrapping |
| End-to-End Live LLM Eval (`npm run eval -- --limit=10`) | **10 / 10 (100%)** | Measured live on `deepseek/deepseek-v4.1-flash-1214` via OpenRouter; full trace in `evals/latest-results.json` |

---

## Screenshots

*(Add deployed screenshots of Genie Chat + Tool Trace, Live Cart + Order Tracker, and MCP Inspector here after deployment.)*
