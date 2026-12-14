import Link from 'next/link';
import { traceStore } from '@/lib/trace-store';
import type { TraceStep } from '@/lib/types';

export const dynamic = 'force-dynamic';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;

function safeColor(color?: string): string {
  return color && HEX_COLOR_RE.test(color) ? color : '#8b5cf6';
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function formatCost(cost: number): string {
  if (cost === 0) return '$0';
  if (cost < 0.001) return `$${cost.toFixed(5)}`;
  return `$${cost.toFixed(4)}`;
}

function stepPreview(step: TraceStep): string {
  if (step.step_type === 'llm_call') {
    return step.prompt?.slice(0, 180) || step.response?.slice(0, 180) || '';
  }
  if (step.step_type === 'tool_call') {
    return `${step.tool_name || 'tool'}(${JSON.stringify(step.tool_input || {}).slice(0, 100)})`;
  }
  if (step.step_type === 'mcp_invoke' && step.mcp) {
    return `${step.mcp.server_name}.${step.mcp.tool_name}()`;
  }
  if (step.step_type === 'agent_spawn') {
    return `Spawning ${step.spawned_agent || 'agent'}`;
  }
  if (step.step_type === 'decision') {
    return step.decision_reason || '';
  }
  if (step.step_type === 'error') {
    return step.error_message || 'Unknown error';
  }
  return '';
}

export default async function SharedTracePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const session = traceStore.getSharedSession(token);

  if (!session) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
        }}
      >
        <div
          style={{
            maxWidth: 460,
            width: '100%',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-medium)',
            borderRadius: 12,
            padding: 28,
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: 32, marginBottom: 12 }}>🔗</div>
          <h1 style={{ fontSize: 20, marginBottom: 8 }}>Shared Trace Unavailable</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 20 }}>
            This share link is invalid or has expired (share links expire after 7 days).
          </p>
          <Link
            href="/"
            className="header-badge clickable"
            style={{ textDecoration: 'none', display: 'inline-flex', padding: '8px 16px' }}
          >
            ← Back to AgentLens
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ height: '100vh', overflowY: 'auto', padding: '24px 32px' }}>
      <div style={{ maxWidth: 980, margin: '0 auto' }}>
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 24,
            paddingBottom: 16,
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="header-logo">🔍</div>
            <div>
              <h1 style={{ fontSize: 18, fontWeight: 700 }}>{session.name}</h1>
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                Shared Trace · Status: {session.status} · Started{' '}
                {new Date(session.started_at).toLocaleString()}
              </div>
            </div>
          </div>
          <Link
            href="/"
            className="header-badge clickable"
            style={{ textDecoration: 'none' }}
          >
            ← Open Dashboard
          </Link>
        </header>

        <div className="stats-bar" style={{ marginBottom: 20, borderRadius: 10 }}>
          <div className="stat-chip">
            <span className="stat-chip-label">Agents</span>
            <span className="stat-chip-value">{session.agents.length}</span>
          </div>
          <div className="stat-chip">
            <span className="stat-chip-label">Steps</span>
            <span className="stat-chip-value">{session.total_steps}</span>
          </div>
          <div className="stat-chip">
            <span className="stat-chip-label">Tokens</span>
            <span className="stat-chip-value">{session.total_tokens.toLocaleString()}</span>
          </div>
          <div className="stat-chip">
            <span className="stat-chip-label">Cost</span>
            <span className="stat-chip-value cost">{formatCost(session.total_cost)}</span>
          </div>
          <div className="stat-chip">
            <span className="stat-chip-label">Duration</span>
            <span className="stat-chip-value">{formatDuration(session.total_duration_ms)}</span>
          </div>
          {session.anomaly_count > 0 && (
            <div className="stat-chip">
              <span className="stat-chip-label">Anomalies</span>
              <span className="stat-chip-value warning">{session.anomaly_count}</span>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {session.steps.map((step) => {
            const color = safeColor(step.agent_color);
            return (
              <div
                key={step.id}
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderLeft: `3px solid ${color}`,
                  borderRadius: 10,
                  padding: 14,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 8,
                    fontSize: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      className="step-agent-badge"
                      style={{
                        color,
                        background: `${color}15`,
                        border: `1px solid ${color}30`,
                      }}
                    >
                      {step.agent_name}
                    </span>
                    <span style={{ color: 'var(--text-secondary)' }}>{step.step_type}</span>
                    {step.model && (
                      <span style={{ color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
                        {step.model}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 10, color: 'var(--text-tertiary)' }}>
                    <span>{formatDuration(step.duration_ms)}</span>
                    {step.cost && step.cost.total_cost > 0 && (
                      <span style={{ color: 'var(--accent-emerald)' }}>
                        {formatCost(step.cost.total_cost)}
                      </span>
                    )}
                  </div>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>
                  {stepPreview(step)}
                </div>
                {step.anomalies && step.anomalies.length > 0 && (
                  <div style={{ marginTop: 8 }}>
                    {step.anomalies.map((a, idx) => (
                      <div key={idx} className={`step-anomaly-bar ${a.severity}`}>
                        <span>{a.severity === 'critical' ? '🚨' : '⚠️'}</span>
                        <span>{a.message}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
