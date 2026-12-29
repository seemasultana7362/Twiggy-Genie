import { NextRequest } from "next/server";
import { streamText, convertToCoreMessages } from "ai";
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

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveAuthenticatedUser(req);
    if (!auth) return unauthorizedResponse();

    const body = await req.json();
    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
    // Keep the most recent 12 turns to keep token usage & credit reservation low
    const messages = rawMessages.slice(-12);

    const model = getLlmModel();
    const pastOrders = await listOrders(auth.userId).catch(() => []);
    const result = streamText({
      model,
      system: buildGenieSystemPrompt(auth.profile, pastOrders),
      messages: convertToCoreMessages(messages),
      tools: createGenieTools(auth.userId, auth.profile),
      maxSteps: 8,
      maxTokens: 600,
      temperature: 0.2,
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
