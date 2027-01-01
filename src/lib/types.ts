// ─── AgentLens Core Types ───────────────────────────────────────────────────

export type LLMProvider = 'openai' | 'anthropic' | 'google' | 'deepseek' | 'xai' | 'meta' | 'ollama' | 'autogen' | 'crewai' | 'langgraph' | 'adk' | 'unknown';

export type StepStatus = 'success' | 'error' | 'timeout' | 'loop_detected';

export type StepType = 'llm_call' | 'tool_call' | 'mcp_invoke' | 'agent_spawn' | 'decision' | 'error';

export interface TokenUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
}

export interface CostBreakdown {
  input_cost: number;
  output_cost: number;
  total_cost: number;
  currency: string;
}

export interface MCPToolCall {
  server_name: string;
  tool_name: string;
  params: Record<string, unknown>;
  result: unknown;
  schema?: Record<string, unknown>;
  duration_ms: number;
  valid: boolean;
  validation_errors?: string[];
}

export interface TraceStep {
  id: string;
  session_id: string;
  agent_name: string;
  agent_color: string;
  step_index: number;
  step_type: StepType;
  status: StepStatus;
  timestamp: string;
  duration_ms: number;

  // LLM call data
  provider?: LLMProvider;
  model?: string;
  prompt?: string;
  system_prompt?: string;
  response?: string;
  temperature?: number;
  tokens?: TokenUsage;
  cost?: CostBreakdown;

  // Tool/MCP call data
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  tool_output?: unknown;
  mcp?: MCPToolCall;

  // Agent orchestration
  parent_step_id?: string;
  child_step_ids?: string[];
  spawned_agent?: string;
  decision_reason?: string;

  // Error data
  error_message?: string;
  error_type?: string;

  // Anomaly detection
  anomalies?: Anomaly[];

  /** SimHash fingerprint of the prompt, computed pre-truncation.
   *  Used for loop detection when storePayloads is false.
   *  32-bit locality-sensitive hash - similar texts produce similar hashes. */
  promptFingerprint?: number;
}

export interface Anomaly {
  type: 'infinite_loop' | 'high_cost' | 'slow_response' | 'empty_response' | 'hallucinated_tool' | 'repeated_prompt';
  severity: 'warning' | 'critical';
  message: string;
  details?: string;
}

export interface TraceSession {
  id: string;
  name: string;
  started_at: string;
  ended_at?: string;
  status: 'running' | 'completed' | 'failed';
  agents: AgentInfo[];
  total_steps: number;
  total_tokens: number;
  total_cost: number;
  total_duration_ms: number;
  anomaly_count: number;
  steps: TraceStep[];
}

export interface AgentInfo {
  name: string;
  color: string;
  model?: string;
  provider?: LLMProvider;
  step_count: number;
  total_tokens: number;
  total_cost: number;
}

export interface SessionSummary {
  id: string;
  name: string;
  started_at: string;
  ended_at?: string;
  status: 'running' | 'completed' | 'failed';
  agent_count: number;
  total_steps: number;
  total_tokens: number;
  total_cost: number;
  anomaly_count: number;
}

// Model pricing per 1M tokens (input/output)
// Updated December 14, 2026: frontier and open-weight model catalogs
export const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  // OpenAI Frontier & Reasoning (December 2026)
  'gpt-6.3-astra': { input: 8.00, output: 40.00 },
  'gpt-6-3-astra': { input: 8.00, output: 40.00 },
  'gpt-6.2-astra': { input: 8.00, output: 40.00 },
  'gpt-6-2-astra': { input: 8.00, output: 40.00 },
  'gpt-6.2-sol': { input: 2.00, output: 10.00 },
  'gpt-6-2-sol': { input: 2.00, output: 10.00 },
  'gpt-6.1-terra': { input: 1.00, output: 5.00 },
  'gpt-6-1-terra': { input: 1.00, output: 5.00 },
  'gpt-6-luna': { input: 0.10, output: 0.50 },
  'gpt-6.0-luna': { input: 0.10, output: 0.50 },
  'gpt-6-astra': { input: 8.00, output: 40.00 },
  'astra-6': { input: 8.00, output: 40.00 },
  'gpt-6-1-sol': { input: 2.00, output: 10.00 },
  'gpt-6.1-sol': { input: 2.00, output: 10.00 },
  'sol-6.1': { input: 2.00, output: 10.00 },
  'gpt-5.6-sol': { input: 3.00, output: 24.00 },
  'gpt-5.6-terra': { input: 2.50, output: 15.00 },
  'gpt-5.6-luna': { input: 0.50, output: 2.00 },

  // Anthropic Frontier & Reasoning (API 2026-10-21 / December 2026)
  'claude-mythos-5-2': { input: 8.00, output: 40.00 },
  'claude-mythos-5.2': { input: 8.00, output: 40.00 },
  'claude-fable-5-2': { input: 8.00, output: 40.00 },
  'claude-fable-5.2': { input: 8.00, output: 40.00 },
  'claude-opus-5-5': { input: 4.00, output: 20.00 },
  'claude-opus-5.5': { input: 4.00, output: 20.00 },
  'claude-sonnet-5-5': { input: 2.00, output: 10.00 },
  'claude-sonnet-5.5': { input: 2.00, output: 10.00 },
  'claude-haiku-5-5': { input: 0.10, output: 0.50 },
  'claude-haiku-5.5': { input: 0.10, output: 0.50 },
  'claude-fable-5-1': { input: 8.00, output: 40.00 },
  'claude-fable-5.1': { input: 8.00, output: 40.00 },
  'claude-fable-5': { input: 8.00, output: 40.00 },
  'claude-mythos-5': { input: 8.00, output: 40.00 },
  'claude-sonnet-5': { input: 2.00, output: 10.00 },

  // Google DeepMind Gemini (December 2026)
  'gemini-4-carbon': { input: 4.00, output: 20.00 },
  'gemini-4.0-carbon': { input: 4.00, output: 20.00 },
  'gemini-4-neon': { input: 3.00, output: 15.00 },
  'gemini-4.0-neon': { input: 3.00, output: 15.00 },
  'gemini-4-hydrogen': { input: 1.50, output: 7.50 },
  'gemini-4.0-hydrogen': { input: 1.50, output: 7.50 },
  // Retired Dec 15, 2026 (kept for historical trace cost replay; migrate defaults to gemini-4-carbon or gemini-4-neon)
  'gemini-4-argon': { input: 4.00, output: 20.00 },
  'gemini-4.0-argon': { input: 4.00, output: 20.00 },
  'gemini-3-8-pro': { input: 1.25, output: 10.00 },
  'gemini-3.8-pro': { input: 1.25, output: 10.00 },
  'gemini-3-8-flash': { input: 0.75, output: 3.75 },
  'gemini-3.8-flash': { input: 0.75, output: 3.75 },
  'gemini-3-8-flash-lite': { input: 0.15, output: 0.60 },
  'gemini-3.8-flash-lite': { input: 0.15, output: 0.60 },
  'gemini-3-8-live': { input: 0.75, output: 3.75 },
  'gemini-3.8-live': { input: 0.75, output: 3.75 },

  // DeepSeek (December 2026)
  'deepseek-v4-pro': { input: 1.32, output: 3.96 },
  'deepseek-flash': { input: 0.30, output: 1.20 },
  'deepseek-chat': { input: 0.27, output: 1.10 },
  'deepseek-v3': { input: 0.27, output: 1.10 },
  'deepseek-r1': { input: 0.55, output: 2.19 },
  'deepseek-reasoner': { input: 0.55, output: 2.19 },

  // xAI Grok (December 2026)
  'grok-4.7-heavy': { input: 5.00, output: 15.00 },
  'grok-4-7-heavy': { input: 5.00, output: 15.00 },
  'grok-4-7': { input: 2.00, output: 6.00 },
  'grok-4.7': { input: 2.00, output: 6.00 },
  'grok-4.7-mini': { input: 0.30, output: 1.20 },
  'grok-4-7-mini': { input: 0.30, output: 1.20 },
  'grok-4.6': { input: 2.00, output: 6.00 },
  'grok-4': { input: 3.00, output: 15.00 },

  // Meta & Open Frontier (December 2026)
  'llama-4-maverick': { input: 0.25, output: 0.85 },
  'llama-4-scout': { input: 0.15, output: 0.50 },
  'llama-4': { input: 0.20, output: 0.60 },
  'mistral-large-4': { input: 0.70, output: 2.10 },
  'mistral-small-4': { input: 0.20, output: 0.60 },
  'qwen4-max': { input: 1.50, output: 4.50 },
  'kimi-k3.1-pro': { input: 2.00, output: 10.00 },
  'kimi-k3-1-pro': { input: 2.00, output: 10.00 },
  'muse-ember-1.1': { input: 0.07, output: 0.35 },
  'muse-ember-1-1': { input: 0.07, output: 0.35 },
  'llama-3-3-70b': { input: 0.35, output: 0.40 },
  'llama-3.3-70b': { input: 0.35, output: 0.40 },
  'mistral-large': { input: 2.00, output: 6.00 },

  // Local / Ollama / SLM (free)
  'llama-3.3': { input: 0, output: 0 },
  'llama-3': { input: 0, output: 0 },
  'llama3': { input: 0, output: 0 },
  'qwen2.5-coder': { input: 0, output: 0 },
};

export function resolveModelPricing(rawModel: string): { input: number; output: number } {
  if (!rawModel) return { input: 0, output: 0 };
  const lower = rawModel.trim().toLowerCase();

  // Local Ollama models (explicit prefix or :tag suffix) are free ($0)
  if (lower.startsWith('ollama/') || lower.includes(':')) {
    const stripped = lower.replace(/^[^/]+\//, '').replace(/:.*$/, '');
    if ( !lower.startsWith('ollama/') && MODEL_PRICING[stripped]) {
      return MODEL_PRICING[stripped];
    }
    return { input: 0, output: 0 };
  }

  // Strip provider prefix (e.g. "openai/gpt-6-astra") and date snapshot suffix (-YYYYMMDD or -YYYY-MM-DD)
  const normalized = lower
    .replace(/^[^/]+\//, '')
    .replace(/:.*$/, '')
    .replace(/-\d{8}$/, '')
    .replace(/-\d{4}-\d{2}-\d{2}$/, '');

  if (MODEL_PRICING[normalized]) return MODEL_PRICING[normalized];

  // Try hyphen and dot variants
  const hyphenated = normalized.replace(/\./g, '-');
  if (MODEL_PRICING[hyphenated]) return MODEL_PRICING[hyphenated];

  // Prefix-matching fallback (longest key first to avoid partial collisions)
  const keys = Object.keys(MODEL_PRICING).sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (normalized.startsWith(key) || hyphenated.startsWith(key)) {
      return MODEL_PRICING[key];
    }
  }

  return { input: 0, output: 0 };
}

export function calculateCost(model: string, tokens: TokenUsage): CostBreakdown {
  const pricing = resolveModelPricing(model);
  const promptTokens = Math.max(0, Number(tokens?.prompt_tokens) || 0);
  const completionTokens = Math.max(0, Number(tokens?.completion_tokens) || 0);
  const rawCacheRead = Math.max(0, Number(tokens?.cache_read_input_tokens) || 0);
  const rawCacheCreation = Math.max(0, Number(tokens?.cache_creation_input_tokens) || 0);
  // Bill Anthropic/prompt-cache read tokens at 0.1x and cache creation at 1.25x input rate
  const cacheReadTokens = Math.min(rawCacheRead, promptTokens);
  const cacheCreationTokens = Math.min(rawCacheCreation, Math.max(0, promptTokens - cacheReadTokens));
  const baseInputTokens = Math.max(0, promptTokens - cacheReadTokens - cacheCreationTokens);
  const effectiveInputTokens = baseInputTokens + cacheReadTokens * 0.1 + cacheCreationTokens * 1.25;
  const input_cost = (effectiveInputTokens / 1_000_000) * pricing.input;
  const output_cost = (completionTokens / 1_000_000) * pricing.output;
  return {
    input_cost: Math.round(input_cost * 1_000_000) / 1_000_000,
    output_cost: Math.round(output_cost * 1_000_000) / 1_000_000,
    total_cost: Math.round((input_cost + output_cost) * 1_000_000) / 1_000_000,
    currency: 'USD',
  };
}
