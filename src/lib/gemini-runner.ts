import type { CoreMessage } from "ai";
import {
  addToCart,
  cancelOrder,
  clearCart,
  getMenu,
  placeOrder,
  previewOrder,
  searchRestaurants,
  trackOrder,
  updateCartItem,
  updateProfile,
  viewCart,
} from "./commerce";
import { GuardrailError } from "./guardrails";
import type { DietType, Profile, SpiceLevel } from "./types";

const GEMINI_TOOL_DECLARATIONS = [
  {
    name: "search_restaurants",
    description:
      "Search restaurants by city, cuisine, keyword, open status, price band, and minimum rating.",
    parameters: {
      type: "OBJECT",
      properties: {
        city: { type: "STRING", description: "City name" },
        cuisine: { type: "STRING", description: "Cuisine filter" },
        query: { type: "STRING", description: "Search keyword" },
        open_only: { type: "BOOLEAN", description: "Only open restaurants (default true)" },
        max_price_band: { type: "INTEGER", description: "Max price band 1-4" },
        min_rating: { type: "NUMBER", description: "Minimum rating 1-5" },
        limit: { type: "INTEGER", description: "Max results (default 8)" },
      },
    },
  },
  {
    name: "get_menu",
    description: "Get a restaurant's menu filtered by the user's diet and allergens.",
    parameters: {
      type: "OBJECT",
      properties: {
        restaurant_id: { type: "STRING", description: "Restaurant ID (e.g. BLR01 or R001)" },
        query: { type: "STRING", description: "Dish keyword filter" },
        diet: { type: "STRING", description: "veg | jain | eggetarian | nonveg" },
        max_price: { type: "NUMBER", description: "Max dish price in INR" },
        spice_level: { type: "STRING", description: "mild | medium | spicy | extra_spicy" },
      },
      required: ["restaurant_id"],
    },
  },
  {
    name: "add_to_cart",
    description:
      "Add a safe menu item to the cart. Enforces diet, allergen, open-hours, single-restaurant, and budget guardrails.",
    parameters: {
      type: "OBJECT",
      properties: {
        menu_item_id: { type: "STRING", description: "Menu item ID" },
        quantity: { type: "INTEGER", description: "Quantity (default 1)" },
        notes: { type: "STRING", description: "Optional cooking notes" },
        replace_cart: { type: "BOOLEAN", description: "Replace existing cart from another restaurant" },
      },
      required: ["menu_item_id"],
    },
  },
  {
    name: "update_cart_item",
    description: "Update quantity (0 to remove) or notes of an item in the cart.",
    parameters: {
      type: "OBJECT",
      properties: {
        cart_item_id: { type: "STRING" },
        quantity: { type: "INTEGER" },
        notes: { type: "STRING" },
      },
      required: ["cart_item_id", "quantity"],
    },
  },
  {
    name: "clear_cart",
    description: "Empty the user's cart completely.",
    parameters: { type: "OBJECT", properties: {} },
  },
  {
    name: "view_cart",
    description: "Inspect the user's current cart, totals, and ETA.",
    parameters: { type: "OBJECT", properties: {} },
  },
  {
    name: "preview_order",
    description:
      "Step 1 of checkout: validate all guardrails and issue a persisted confirmation_id. Always show this to the user before calling place_order.",
    parameters: {
      type: "OBJECT",
      properties: {
        delivery_address: { type: "STRING" },
        max_budget: { type: "NUMBER" },
      },
    },
  },
  {
    name: "place_order",
    description:
      "Step 2 of checkout: place the order using confirmation_id AFTER explicit user confirmation. For totals > 2000, requires high_value_confirmed=true after secondary confirmation.",
    parameters: {
      type: "OBJECT",
      properties: {
        confirmation_id: { type: "STRING" },
        delivery_address: { type: "STRING" },
        high_value_confirmed: { type: "BOOLEAN" },
      },
      required: ["confirmation_id"],
    },
  },
  {
    name: "track_order",
    description: "Track live status and event timeline of an order.",
    parameters: {
      type: "OBJECT",
      properties: {
        order_id: { type: "STRING" },
      },
      required: ["order_id"],
    },
  },
  {
    name: "cancel_order",
    description: "Cancel an order if it is still PLACED or ACCEPTED.",
    parameters: {
      type: "OBJECT",
      properties: {
        order_id: { type: "STRING" },
        reason: { type: "STRING" },
      },
      required: ["order_id"],
    },
  },
  {
    name: "save_preference",
    description: "Save a long-term dining preference mentioned by the user.",
    parameters: {
      type: "OBJECT",
      properties: {
        key: { type: "STRING" },
        value: { type: "STRING" },
      },
      required: ["key", "value"],
    },
  },
];

async function executeGenieTool(
  name: string,
  args: Record<string, unknown>,
  userId: string,
  profile: Profile
): Promise<unknown> {
  try {
    switch (name) {
      case "search_restaurants":
        return await searchRestaurants(userId, {
          city: typeof args.city === "string" ? args.city : undefined,
          cuisine: typeof args.cuisine === "string" ? args.cuisine : undefined,
          query: typeof args.query === "string" ? args.query : undefined,
          open_only: typeof args.open_only === "boolean" ? args.open_only : true,
          max_price_band:
            typeof args.max_price_band === "number" ? args.max_price_band : undefined,
          min_rating: typeof args.min_rating === "number" ? args.min_rating : undefined,
          limit: typeof args.limit === "number" ? args.limit : 8,
        });
      case "get_menu":
        return await getMenu(userId, {
          restaurant_id: String(args.restaurant_id || ""),
          query: typeof args.query === "string" ? args.query : undefined,
          diet: typeof args.diet === "string" ? (args.diet as DietType) : undefined,
          max_price: typeof args.max_price === "number" ? args.max_price : undefined,
          spice_level:
            typeof args.spice_level === "string"
              ? (args.spice_level as SpiceLevel)
              : undefined,
        });
      case "add_to_cart":
        return await addToCart(userId, {
          menu_item_id: String(args.menu_item_id || ""),
          quantity: typeof args.quantity === "number" ? args.quantity : 1,
          notes: typeof args.notes === "string" ? args.notes : "",
          replace_cart: Boolean(args.replace_cart),
        });
      case "update_cart_item":
        return await updateCartItem(
          userId,
          String(args.cart_item_id || ""),
          Number(args.quantity ?? 0),
          typeof args.notes === "string" ? args.notes : undefined
        );
      case "clear_cart":
        return await clearCart(userId);
      case "view_cart":
        return await viewCart(userId);
      case "preview_order":
        return await previewOrder(userId, {
          delivery_address:
            typeof args.delivery_address === "string"
              ? args.delivery_address
              : undefined,
          max_budget: typeof args.max_budget === "number" ? args.max_budget : undefined,
        });
      case "place_order":
        return await placeOrder(userId, {
          confirmation_id: String(args.confirmation_id || ""),
          delivery_address:
            typeof args.delivery_address === "string"
              ? args.delivery_address
              : undefined,
          high_value_confirmed: Boolean(args.high_value_confirmed),
        });
      case "track_order":
        return await trackOrder(userId, String(args.order_id || ""));
      case "cancel_order":
        return await cancelOrder(
          userId,
          String(args.order_id || ""),
          typeof args.reason === "string" ? args.reason : "Cancelled by user"
        );
      case "save_preference": {
        const merged = {
          ...(profile.learned_preferences || {}),
          [String(args.key || "pref")]: String(args.value || ""),
        };
        const updated = await updateProfile(userId, {
          learned_preferences: merged,
        });
        return { saved: true, learned_preferences: updated.learned_preferences };
      }
      default:
        return { ok: false, error: "UNKNOWN_TOOL", message: `Unknown tool: ${name}` };
    }
  } catch (err) {
    if (err instanceof GuardrailError) {
      return { ok: false, ...err.toJSON() };
    }
    return {
      ok: false,
      error: "TOOL_ERROR",
      message: err instanceof Error ? err.message : "Tool execution failed",
    };
  }
}

/**
 * Runs multi-step tool calling directly against Google's official Gemini API,
 * preserving raw parts (including Gemini 3.x thoughtSignature) across turns,
 * and returns a Vercel AI SDK Data Stream Response compatible with useChat().
 */
export function createNativeGeminiStreamResponse(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  messages: CoreMessage[];
  userId: string;
  profile: Profile;
}): Response {
  const encoder = new TextEncoder();
  const messageId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (prefix: string, payload: unknown) => {
        controller.enqueue(encoder.encode(`${prefix}:${JSON.stringify(payload)}\n`));
      };

      try {
        send("f", { messageId });

        const contents: Array<{ role: string; parts: unknown[] }> = params.messages.map(
          (m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: typeof m.content === "string" ? m.content : "" }],
          })
        );

        const fallbackModels = Array.from(
          new Set([
            params.model,
            "gemini-3.5-flash",
            "gemini-2.5-flash-lite",
            "gemini-2.0-flash",
          ])
        );

        let totalPromptTokens = 0;
        let totalCompletionTokens = 0;

        for (let step = 0; step < 8; step++) {
          let data: Record<string, unknown> | null = null;
          let lastErr = "Gemini API error";

          // Try configured model first; on 429/503 high-demand spikes, retry & fall back cleanly
          for (const candidateModel of fallbackModels) {
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
              candidateModel
            )}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

            let succeeded = false;
            for (let attempt = 0; attempt < 2; attempt++) {
              const resp = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  systemInstruction: { parts: [{ text: params.systemPrompt }] },
                  contents,
                  tools: [{ functionDeclarations: GEMINI_TOOL_DECLARATIONS }],
                  generationConfig: {
                    temperature: 0.2,
                    maxOutputTokens: 700,
                  },
                }),
              });

              const json = (await resp.json().catch(() => ({}))) as Record<
                string,
                unknown
              >;
              if (resp.ok) {
                data = json;
                succeeded = true;
                break;
              }

              const errObj = json?.error as { message?: string } | undefined;
              lastErr = errObj?.message || `Gemini API error (${resp.status})`;

              if (resp.status === 503 || resp.status === 429) {
                await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
                continue;
              }
              // Non-transient error (e.g. 404 model unavailable) -> try next fallback model
              break;
            }
            if (succeeded) break;
          }

          if (!data) {
            send("3", lastErr);
            break;
          }

          const usageMeta = data?.usageMetadata as
            | { promptTokenCount?: number; candidatesTokenCount?: number }
            | undefined;
          totalPromptTokens += Number(usageMeta?.promptTokenCount || 0);
          totalCompletionTokens += Number(usageMeta?.candidatesTokenCount || 0);

          const candidates = data?.candidates as
            | Array<{ content?: { parts?: Array<Record<string, unknown>> } }>
            | undefined;
          const candidate = candidates?.[0];
          const rawParts: Array<Record<string, unknown>> =
            candidate?.content?.parts ?? [];

          // Preserve raw parts verbatim (including thoughtSignature) in conversation
          contents.push({ role: "model", parts: rawParts });

          const functionCalls = rawParts.filter((p) => p.functionCall);
          const textParts = rawParts
            .filter((p) => typeof p.text === "string" && !p.thought)
            .map((p) => String(p.text));

          if (functionCalls.length > 0) {
            const functionResponseParts: unknown[] = [];

            for (let i = 0; i < functionCalls.length; i++) {
              const fc = functionCalls[i].functionCall as {
                name: string;
                args?: Record<string, unknown>;
              };
              const toolCallId = `call_${step}_${i}_${Date.now()}`;
              const toolArgs = fc.args ?? {};

              send("9", { toolCallId, toolName: fc.name, args: toolArgs });

              const result = await executeGenieTool(
                fc.name,
                toolArgs,
                params.userId,
                params.profile
              );

              send("a", { toolCallId, result });

              functionResponseParts.push({
                functionResponse: {
                  name: fc.name,
                  response: { result },
                },
              });
            }

            contents.push({ role: "user", parts: functionResponseParts });
            send("e", {
              finishReason: "tool-calls",
              usage: {
                promptTokens: totalPromptTokens,
                completionTokens: totalCompletionTokens,
              },
              isContinued: false,
            });
            continue;
          }

          // Final text answer — stream cleanly in chunks
          const finalText = textParts.join("").trim();
          if (finalText) {
            send("0", finalText);
          }

          send("e", {
            finishReason: "stop",
            usage: {
              promptTokens: totalPromptTokens,
              completionTokens: totalCompletionTokens,
            },
            isContinued: false,
          });
          send("d", {
            finishReason: "stop",
            usage: {
              promptTokens: totalPromptTokens,
              completionTokens: totalCompletionTokens,
            },
          });
          break;
        }
      } catch (err) {
        send("3", err instanceof Error ? err.message : String(err));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Vercel-AI-Data-Stream": "v1",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
