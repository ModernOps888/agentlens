// ─── Trace Ingestion API ────────────────────────────────────────────────────
// POST /api/ingest — Receives trace steps from the Python/JS SDK
// POST /api/ingest?action=end — Marks a session as completed

import { NextResponse } from 'next/server';
import { traceStore } from '@/lib/trace-store';
import { authorizeMutation, authorizeRead, readJsonBodyWithLimit } from '@/lib/api-auth';

const MAX_INGEST_BYTES = 1_048_576; // 1 MiB

export async function POST(request: Request) {
  const authError = authorizeMutation(request);
  if (authError) return authError;

  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action');

    const parsed = await readJsonBodyWithLimit<Record<string, unknown>>(request, MAX_INGEST_BYTES);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    // End session
    if (action === 'end') {
      const sessionId = typeof body.session_id === 'string' ? body.session_id : '';
      const status = body.status === 'completed' || body.status === 'failed' ? body.status : 'completed';
      if (!sessionId) {
        return NextResponse.json({ error: 'session_id required' }, { status: 400 });
      }
      traceStore.endSession(sessionId, status);
      return NextResponse.json({ ok: true, session_id: sessionId });
    }

    // Ingest a single step
    if (!body.session_id || !body.agent_name) {
      return NextResponse.json(
        { error: 'session_id and agent_name are required' },
        { status: 400 }
      );
    }

    const step = traceStore.ingestStep(body);

    return NextResponse.json({
      ok: true,
      step_id: step.id,
      session_id: step.session_id,
      anomalies: step.anomalies?.length || 0,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// GET /api/ingest - Returns all live sessions
export async function GET(request: Request) {
  const authError = authorizeRead(request);
  if (authError) return authError;

  const sessions = traceStore.getAllSessions();
  return NextResponse.json(sessions);
}
