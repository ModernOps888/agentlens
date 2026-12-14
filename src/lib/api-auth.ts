import { createHash, timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';

/**
 * Optional bearer token guard for mutating API routes.
 * When AGENTLENS_API_KEY is unset/empty, mutations remain open for local dev.
 * When set, requires `Authorization: Bearer <AGENTLENS_API_KEY>`.
 */
export function authorizeMutation(request: Request): NextResponse | null {
  const expectedKey = process.env.AGENTLENS_API_KEY?.trim();
  if (!expectedKey) return null;

  const authHeader = request.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return NextResponse.json({ error: 'Unauthorized: Bearer token required' }, { status: 401 });
  }

  const providedDigest = createHash('sha256').update(match[1].trim(), 'utf8').digest();
  const expectedDigest = createHash('sha256').update(expectedKey, 'utf8').digest();
  if (!timingSafeEqual(providedDigest, expectedDigest)) {
    return NextResponse.json({ error: 'Unauthorized: Invalid API key' }, { status: 401 });
  }

  return null;
}

/**
 * Read and parse a JSON request body with a strict byte-size cap.
 */
export async function readJsonBodyWithLimit<T = Record<string, unknown>>(
  request: Request,
  maxBytes: number = 1_048_576
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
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
