// ─── Server-Sent Events (SSE) Stream ────────────────────────────────────────
// GET /api/stream — Real-time trace streaming via SSE
// Clients connect and receive live step/session events as they arrive.

import { traceStore } from '@/lib/trace-store';
import { authorizeRead } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const VSCODE_WEBVIEW_ORIGIN_RE = /^vscode-webview:\/\/[a-zA-Z0-9._-]+$/;

function getLoopbackWebviewCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('origin')?.trim();
  if (!origin || !VSCODE_WEBVIEW_ORIGIN_RE.test(origin)) {
    return {};
  }

  let hostname = '';
  try {
    hostname = new URL(request.url).hostname.toLowerCase();
  } catch {
    return {};
  }

  if (!LOOPBACK_HOSTS.has(hostname)) {
    return {};
  }

  return {
    'Access-Control-Allow-Origin': origin,
    'Vary': 'Origin',
  };
}

export async function OPTIONS(request: Request) {
  const corsHeaders = getLoopbackWebviewCorsHeaders(request);
  if (Object.keys(corsHeaders).length === 0) {
    return new Response(null, { status: 403 });
  }
  return new Response(null, {
    status: 204,
    headers: {
      ...corsHeaders,
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, x-api-key, Cache-Control',
    },
  });
}

export async function GET(request: Request) {
  const authError = authorizeRead(request, { allowQueryParam: true });
  if (authError) return authError;

  const corsHeaders = getLoopbackWebviewCorsHeaders(request);

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const cleanup = () => {
    if (heartbeat) {
      clearInterval(heartbeat);
      heartbeat = null;
    }
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
  };

  const stream = new ReadableStream({
    start(controller) {
      // Send initial heartbeat
      controller.enqueue(encoder.encode(`event: connected\ndata: ${JSON.stringify({ status: 'connected', timestamp: new Date().toISOString() })}\n\n`));

      // Subscribe to trace store events
      unsubscribe = traceStore.subscribe((event: string, data: unknown) => {
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          cleanup();
        }
      });

      // Send heartbeat every 30s to keep connection alive
      heartbeat = setInterval(() => {
        try {
          controller.enqueue(
            encoder.encode(`event: heartbeat\ndata: ${JSON.stringify({ timestamp: new Date().toISOString() })}\n\n`)
          );
        } catch {
          cleanup();
        }
      }, 30000);

      // Cleanup when client disconnects
      request.signal.addEventListener('abort', cleanup);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
      ...corsHeaders,
    },
  });
}
