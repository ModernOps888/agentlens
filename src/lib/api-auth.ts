import { createHash, timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';

function extractApiKey(request: Request, allowQueryParam: boolean): string | null {
  const authHeader = request.headers.get('authorization') || '';
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  if (bearerMatch) {
    const token = bearerMatch[1].trim();
    if (token) return token;
  }

  const headerKey = request.headers.get('x-api-key')?.trim();
  if (headerKey) return headerKey;

  if (allowQueryParam) {
    try {
      const queryKey = new URL(request.url).searchParams.get('api_key')?.trim();
      if (queryKey) return queryKey;
    } catch {
      // Ignore malformed URL and fall through to unauthorized
    }
  }

  return null;
}

function verifyApiKey(providedKey: string, expectedKey: string): boolean {
  const providedDigest = createHash('sha256').update(providedKey, 'utf8').digest();
  const expectedDigest = createHash('sha256').update(expectedKey, 'utf8').digest();
  return timingSafeEqual(providedDigest, expectedDigest);
}

/**
 * Optional API key guard for mutating API routes.
 * When AGENTLENS_API_KEY is unset/empty, mutations remain open for local dev.
 * When set, requires `Authorization: Bearer <AGENTLENS_API_KEY>` or `x-api-key: <AGENTLENS_API_KEY>`.
 */
export function authorizeMutation(request: Request): NextResponse | null {
  const expectedKey = process.env.AGENTLENS_API_KEY?.trim();
  if (!expectedKey) return null;

  const providedKey = extractApiKey(request, false);
  if (!providedKey) {
    return NextResponse.json(
      { error: 'Unauthorized: Bearer token or x-api-key header required' },
      { status: 401 }
    );
  }

  if (!verifyApiKey(providedKey, expectedKey)) {
    return NextResponse.json({ error: 'Unauthorized: Invalid API key' }, { status: 401 });
  }

  return null;
}

/**
 * Optional API key guard for read and SSE stream API routes.
 * When AGENTLENS_API_KEY is unset/empty, reads remain open for local dev.
 * When set, requires `Authorization: Bearer <AGENTLENS_API_KEY>` or `x-api-key: <AGENTLENS_API_KEY>`,
 * plus optional `?api_key=` query parameter ONLY when `allowQueryParam` is true (for EventSource).
 */
export function authorizeRead(
  request: Request,
  options?: { allowQueryParam?: boolean }
): NextResponse | null {
  const expectedKey = process.env.AGENTLENS_API_KEY?.trim();
  if (!expectedKey) return null;

  const providedKey = extractApiKey(request, options?.allowQueryParam === true);
  if (!providedKey) {
    return NextResponse.json(
      { error: 'Unauthorized: API key required' },
      { status: 401 }
    );
  }

  if (!verifyApiKey(providedKey, expectedKey)) {
    return NextResponse.json({ error: 'Unauthorized: Invalid API key' }, { status: 401 });
  }

  return null;
}

/**
 * Read and parse a JSON request body with strict Content-Type enforcement and byte-size cap.
 * Rejects non-JSON Content-Type headers with HTTP 415 to block cross-origin text/plain CSRF.
 */
export async function readJsonBodyWithLimit<T = Record<string, unknown>>(
  request: Request,
  maxBytes: number = 1_048_576
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  const contentType = (request.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Unsupported Media Type: Content-Type must include application/json' },
        { status: 415 }
      ),
    };
  }

  const contentLength = request.headers.get('content-length');
  if (contentLength !== null) {
    const parsedLen = Number(contentLength);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: `Payload too large (max ${maxBytes} bytes)` },
          { status: 413 }
        ),
      };
    }
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Failed to read request body' }, { status: 400 }),
    };
  }

  if (Buffer.byteLength(rawText, 'utf8') > maxBytes) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: `Payload too large (max ${maxBytes} bytes)` },
        { status: 413 }
      ),
    };
  }

  if (!rawText.trim()) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Empty JSON body' }, { status: 400 }),
    };
  }

  try {
    const data = JSON.parse(rawText) as T;
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return {
        ok: false,
        response: NextResponse.json({ error: 'JSON object body required' }, { status: 400 }),
      };
    }
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 }),
    };
  }
}
