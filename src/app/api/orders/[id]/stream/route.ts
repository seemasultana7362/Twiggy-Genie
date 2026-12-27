import { NextRequest } from "next/server";
import { resolveAuthenticatedUser } from "@/lib/auth";
import { trackOrder } from "@/lib/commerce";
import { unauthorizedResponse } from "@/lib/api-utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await resolveAuthenticatedUser(req);
  if (!auth) return unauthorizedResponse();

  const { id } = await context.params;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let lastStatus: string | null = null;
      let closed = false;

      const cleanup = () => {
        closed = true;
      };
      req.signal.addEventListener("abort", cleanup);

      const sendEvent = (eventName: string, payload: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(
              `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`
            )
          );
        } catch {
          closed = true;
        }
      };

      const maxDurationMs = 5 * 60 * 1000;
      const startedAt = Date.now();

      while (!closed && Date.now() - startedAt < maxDurationMs) {
        try {
          const order = await trackOrder(auth.userId, id);
          if (order.status !== lastStatus) {
            lastStatus = order.status;
            sendEvent("status", {
              order_id: order.id,
              status: order.status,
              restaurant_name: order.restaurant_name,
              total: order.total,
              eta_mins: order.eta_mins,
              events: order.events ?? [],
              updated_at: order.updated_at,
            });
          } else {
            sendEvent("heartbeat", { status: order.status, ts: Date.now() });
          }

          if (order.status === "DELIVERED" || order.status === "CANCELLED") {
            sendEvent("done", { order_id: order.id, status: order.status });
            break;
          }
        } catch (err) {
          sendEvent("error", {
            message: err instanceof Error ? err.message : "Tracking error",
          });
          break;
        }

        await new Promise((resolve) => setTimeout(resolve, 2500));
      }

      if (!closed) {
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
