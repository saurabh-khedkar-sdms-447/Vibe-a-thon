import { errorResponse } from "@/lib/http";
import { currentVersion, subscribe, subscriberCount, type LiveEvent } from "@/lib/live-bus";
import { ensureWatching } from "@/lib/live";

const MAX_STREAMS = 100;
const HEARTBEAT_MS = 15_000;
const RETRY_MS = 1_000;

/**
 * Server-Sent Events: one `change` event per write or time boundary. Events carry only a version and a reason,
 * never guest data; screens re-fetch through their usual routes.
 */
export async function GET(request: Request) {
  if (subscriberCount() >= MAX_STREAMS) {
    return errorResponse(503, "Too many live connections. Falling back to refresh.");
  }

  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const send = (text: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          cleanup();
        }
      };
      const unsubscribe = subscribe((event: LiveEvent) => send(`event: change\ndata: ${JSON.stringify(event)}\n\n`));
      const heartbeat = setInterval(() => send(": ping\n\n"), HEARTBEAT_MS);
      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Already closed by the client.
        }
      };
      request.signal.addEventListener("abort", cleanup);
      send(`retry: ${RETRY_MS}\nevent: hello\ndata: ${JSON.stringify({ version: currentVersion() })}\n\n`);
      ensureWatching();
    },
    cancel() {
      cleanup();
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
