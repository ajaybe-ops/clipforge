import { NextRequest } from "next/server";
import { getProjectSnapshot } from "@/lib/queries";
import { isUuid } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Server-Sent Events stream for live pipeline status. The web app owns this
 * endpoint (polling Postgres); the Python worker just writes rows/events.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  if (!isUuid(params.id)) {
    return new Response("Invalid project id", { status: 400 });
  }

  const encoder = new TextEncoder();
  let closed = false;
  let busy = false;
  let interval: ReturnType<typeof setInterval> | undefined;

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
          );
        } catch {
          closed = true;
        }
      };

      const tick = async () => {
        if (busy || closed) return;
        busy = true;
        try {
          const snapshot = await getProjectSnapshot(params.id);
          if (!snapshot) {
            send("error", { error: "Project not found" });
            cleanup();
            return;
          }
          send("snapshot", snapshot);
        } catch (error) {
          send("error", {
            error: error instanceof Error ? error.message : "Failed to load project",
          });
        } finally {
          busy = false;
        }
      };

      const cleanup = () => {
        if (closed) return;
        closed = true;
        if (interval) clearInterval(interval);
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      request.signal.addEventListener("abort", cleanup);
      void tick();
      interval = setInterval(tick, 1500);
    },
    cancel() {
      closed = true;
      if (interval) clearInterval(interval);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
