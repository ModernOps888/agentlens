// ─── Storage Configuration API ──────────────────────────────────────────────
// GET  /api/storage — View current config and stats
// POST /api/storage — Update storage configuration (sampling, TTL, limits)

import { NextResponse } from 'next/server';
import { traceStore } from '@/lib/trace-store';
import { authorizeMutation, authorizeRead, readJsonBodyWithLimit } from '@/lib/api-auth';

const MAX_STORAGE_BYTES = 65_536; // 64 KiB

export async function GET(request: Request) {
  const authError = authorizeRead(request);
  if (authError) return authError;

  return NextResponse.json({
    config: traceStore.getConfig(),
    stats: traceStore.getStats(),
  });
}

export async function POST(request: Request) {
  const authError = authorizeMutation(request);
  if (authError) return authError;

  try {
    const parsed = await readJsonBodyWithLimit<Record<string, unknown>>(request, MAX_STORAGE_BYTES);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    // Validate and apply config updates
    const updates: Record<string, unknown> = {};

    const MAX_TTL_MS = 365 * 24 * 60 * 60 * 1000; // 365 days
    const MAX_SESSIONS_CAP = 10_000;
    const MAX_STEPS_CAP = 50_000;
    const MAX_PAYLOAD_CHARS_CAP = 1_000_000;

    if (typeof body.samplingRate === 'number' && Number.isFinite(body.samplingRate)) {
      updates.samplingRate = Math.max(0, Math.min(1, body.samplingRate));
    }
    if (typeof body.ttlMs === 'number' && Number.isFinite(body.ttlMs)) {
      updates.ttlMs = Math.max(0, Math.min(MAX_TTL_MS, Math.floor(body.ttlMs)));
    }
    if (typeof body.maxSessions === 'number' && Number.isFinite(body.maxSessions)) {
      updates.maxSessions = Math.max(0, Math.min(MAX_SESSIONS_CAP, Math.floor(body.maxSessions)));
    }
    if (typeof body.maxStepsPerSession === 'number' && Number.isFinite(body.maxStepsPerSession)) {
      updates.maxStepsPerSession = Math.max(0, Math.min(MAX_STEPS_CAP, Math.floor(body.maxStepsPerSession)));
    }
    if (typeof body.storePayloads === 'boolean') {
      updates.storePayloads = body.storePayloads;
    }
    if (typeof body.maxPayloadChars === 'number' && Number.isFinite(body.maxPayloadChars)) {
      updates.maxPayloadChars = Math.max(0, Math.min(MAX_PAYLOAD_CHARS_CAP, Math.floor(body.maxPayloadChars)));
    }

    traceStore.configure(updates);

    // Force a cleanup if requested
    if (body.forceCleanup) {
      traceStore.cleanup();
    }

    return NextResponse.json({
      ok: true,
      config: traceStore.getConfig(),
      stats: traceStore.getStats(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
