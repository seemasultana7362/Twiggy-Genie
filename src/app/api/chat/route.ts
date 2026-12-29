import { NextRequest } from "next/server";
import { streamText, type CoreMessage } from "ai";
import { resolveAuthenticatedUser } from "@/lib/auth";
import { listOrders } from "@/lib/commerce";
import {
  buildGenieSystemPrompt,
  createGenieTools,
  getLlmModel,
} from "@/lib/agent";
import { handleApiError, unauthorizedResponse } from "@/lib/api-utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Normalizes incoming UI chat history into clean alternating user/assistant
 * CoreMessages so Gemini's strict turn-ordering requirement
 * ("function call turn comes immediately after a user turn or function response turn")
 * is never violated by stale client-side toolInvocations or consecutive user turns.
 */
function sanitizeChatHistory(raw: unknown[]): CoreMessage[] {
  const cleaned: Array<{ role: "user" | "assistant"; content: string }> = [];

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const msg = item as {
      role?: string;
      content?: unknown;
      parts?: Array<{ type?: string; text?: string }>;
    };
    if (msg.role !== "user" && msg.role !== "assistant") continue;

    let text = typeof msg.content === "string" ? msg.content.trim() : "";
    if (!text && Array.isArray(msg.parts)) {
      text = msg.parts
        .filter((p) => p?.type === "text" && typeof p.text === "string")
        .map((p) => p.text)
        .join(" ")
        .trim();
    }
    if (!text) continue;

    // Merge consecutive messages of the same role (required by Gemini)
    const prev = cleaned[cleaned.length - 1];
    if (prev && prev.role === msg.role) {
      prev.content = `${prev.content}\n${text}`;
    } else {
      cleaned.push({ role: msg.role, content: text });
    }
  }

  // Keep the most recent 12 turns and ensure history starts with a user turn
  const recent = cleaned.slice(-12);
  while (recent.length > 0 && recent[0].role !== "user") {
    recent.shift();
  }

  return recent;
}

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveAuthenticatedUser(req);
    if (!auth) return unauthorizedResponse();

    const body = await req.json();
    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
    const messages = sanitizeChatHistory(rawMessages);

    if (messages.length === 0) {
      return new Response(
        JSON.stringify({ error: "EMPTY_MESSAGE", message: "Please enter a message." }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const model = getLlmModel();
    const pastOrders = await listOrders(auth.userId).catch(() => []);
    const result = streamText({
      model,
      system: buildGenieSystemPrompt(auth.profile, pastOrders),
      messages,
      tools: createGenieTools(auth.userId, auth.profile),
      maxSteps: 8,
      maxTokens: 600,
      temperature: 0.2,
      providerOptions: {
        google: {
          thinkingConfig: {
            thinkingBudget: 0,
          },
        },
      },
      onError: ({ error }) => {
        console.error("[Chat Stream Error]", error);
      },
    });

    return result.toDataStreamResponse({
      getErrorMessage: (err) =>
        err instanceof Error ? err.message : String(err),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
