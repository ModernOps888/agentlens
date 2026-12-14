// ─── Team Collaboration API ─────────────────────────────────────────────────
// POST /api/share — Generate a shareable link for a session
// GET  /api/share?token=xxx — Retrieve a shared session

import { NextResponse } from 'next/server';
import { traceStore } from '@/lib/trace-store';
import { demoSessions } from '@/lib/demo-data';
import { authorizeMutation, readJsonBodyWithLimit } from '@/lib/api-auth';

const MAX_SHARE_BYTES = 65_536; // 64 KiB

export async function POST(request: Request) {
  const authError = authorizeMutation(request);
  if (authError) return authError;

  try {
    const parsed = await readJsonBodyWithLimit<{ session_id?: unknown }>(request, MAX_SHARE_BYTES);
    if (!parsed.ok) return parsed.response;
    const sessionId = typeof parsed.data.session_id === 'string' ? parsed.data.session_id.trim() : '';

    if (!sessionId) {
      return NextResponse.json({ error: 'session_id required' }, { status: 400 });
    }

    const demoFallback = demoSessions.find(s => s.id === sessionId);
    const token = traceStore.shareSession(sessionId, demoFallback);

    if (!token) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    const shareUrl = `/shared/${token}`;

    return NextResponse.json({
      ok: true,
      token,
      share_url: shareUrl,
      expires_in: '7 days',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get('token');

  if (!token) {
    return NextResponse.json({ error: 'token required' }, { status: 400 });
  }

  const session = traceStore.getSharedSession(token);

  if (!session) {
    return NextResponse.json({ error: 'Shared session not found or expired' }, { status: 404 });
  }

  return NextResponse.json(session);
}
