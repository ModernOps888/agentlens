/**
 * AgentLens Node.js/TypeScript SDK
 *
 * Trace your AI agents with one line of code.
 * Supports: OpenAI, Anthropic (Claude), Google (Gemini), and any provider via manual tracing.
 *
 * @example
 * ```typescript
 * import { AgentLens } from './sdk/node/dist'; // Local install from this GitHub repo (do not install third-party 'agentlens-sdk' from npm)
 *
 * const lens = new AgentLens({ sessionName: 'My Pipeline' });
 *
 * // Automatic OpenAI wrapping
 * const client = lens.wrapOpenAI(new OpenAI());
 * const response = await client.chat.completions.create({ model: 'gpt-6.3-astra', messages: [...] });
 *
 * // Automatic Anthropic (Claude) wrapping
 * const claude = lens.wrapAnthropic(new Anthropic());
 * const msg = await claude.messages.create({ model: 'claude-sonnet-5-5', max_tokens: 1024, messages: [...] });
 *
 * // Automatic Google Gemini wrapping (@google/genai)
 * const ai = lens.wrapGoogle(new GoogleGenAI({ apiKey: 'API_KEY' }));
 * const result = await ai.models.generateContent({ model: 'gemini-4-carbon', contents: 'Explain quantum computing' });
 *
 * // Manual tracing
 * await lens.traceLLMCall({ agentName: 'Agent', model: 'gpt-6.3-astra', prompt: '...', response: '...' });
 *
 * await lens.end();
 * ```
 */

import { randomUUID } from 'crypto';

const DEFAULT_URL = 'http://localhost:3000';

interface AgentLensOptions {
  sessionName?: string;
  serverUrl?: string;
  sessionId?: string;
  apiKey?: string;
}

interface TokenUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
}

interface LLMCallOptions {
  agentName: string;
  model?: string;
  provider?: string;
  prompt?: string;
  systemPrompt?: string;
  response?: string;
  temperature?: number;
  tokens?: TokenUsage;
  durationMs?: number;
  status?: string;
}

interface ToolCallOptions {
  agentName: string;
  toolName: string;
  toolInput?: Record<string, unknown>;
  toolOutput?: unknown;
  durationMs?: number;
  status?: string;
}

interface MCPCallOptions {
  agentName: string;
  serverName: string;
  toolName: string;
  params?: Record<string, unknown>;
  result?: unknown;
  durationMs?: number;
  status?: string;
}

export class AgentLens {
  private serverUrl: string;
  private sessionId: string;
  private sessionName: string;
  private apiKey?: string;

  constructor(options: AgentLensOptions = {}) {
    this.serverUrl = (options.serverUrl || DEFAULT_URL).replace(/\/$/, '');
    this.sessionId = options.sessionId || randomUUID();
    this.sessionName = options.sessionName || 'Untitled Session';
    this.apiKey = options.apiKey || process.env.AGENTLENS_API_KEY;
  }

  private async send(data: Record<string, unknown>, action?: string): Promise<Record<string, unknown>> {
    let url = `${this.serverUrl}/api/ingest`;
    if (action) url += `?action=${action}`;

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.apiKey) {
      headers['Authorization'] = `Bearer ${this.apiKey}`;
    }

    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(5000),
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} ${resp.statusText}`);
      }
      return await resp.json() as Record<string, unknown>;
    } catch (err) {
      console.warn(`AgentLens send failed: ${err}`);
      return { ok: false, error: String(err) };
    }
  }

  // ─── Core Trace Methods ─────────────────────────────────────────────

  /** Trace an LLM API call */
  async traceLLMCall(opts: LLMCallOptions): Promise<Record<string, unknown>> {
    return this.send({
      session_id: this.sessionId,
      session_name: this.sessionName,
      agent_name: opts.agentName,
      step_type: 'llm_call',
      status: opts.status || 'success',
      provider: opts.provider || 'openai',
      model: opts.model || 'unknown',
      prompt: opts.prompt || '',
      system_prompt: opts.systemPrompt || '',
      response: opts.response || '',
      temperature: opts.temperature,
      tokens: opts.tokens,
      duration_ms: opts.durationMs || 0,
    });
  }

  /** Trace a tool invocation */
  async traceToolCall(opts: ToolCallOptions): Promise<Record<string, unknown>> {
    return this.send({
      session_id: this.sessionId,
      session_name: this.sessionName,
      agent_name: opts.agentName,
      step_type: 'tool_call',
      status: opts.status || 'success',
      tool_name: opts.toolName,
      tool_input: opts.toolInput || {},
      tool_output: opts.toolOutput,
      duration_ms: opts.durationMs || 0,
    });
  }

  /** Trace an MCP tool invocation */
  async traceMCPCall(opts: MCPCallOptions): Promise<Record<string, unknown>> {
    return this.send({
      session_id: this.sessionId,
      session_name: this.sessionName,
      agent_name: opts.agentName,
      step_type: 'mcp_invoke',
      status: opts.status || 'success',
      mcp_server: opts.serverName,
      mcp_tool: opts.toolName,
      mcp_params: opts.params || {},
      mcp_result: opts.result,
      duration_ms: opts.durationMs || 0,
    });
  }

  /** Trace an agent spawn */
  async traceAgentSpawn(parentAgent: string, spawnedAgent: string, reason?: string): Promise<Record<string, unknown>> {
    return this.send({
      session_id: this.sessionId,
      session_name: this.sessionName,
      agent_name: parentAgent,
      step_type: 'agent_spawn',
      spawned_agent: spawnedAgent,
      decision_reason: reason || '',
      duration_ms: 0,
    });
  }

  /** Trace a decision point */
  async traceDecision(agentName: string, reason: string, durationMs?: number): Promise<Record<string, unknown>> {
    return this.send({
      session_id: this.sessionId,
      session_name: this.sessionName,
      agent_name: agentName,
      step_type: 'decision',
      decision_reason: reason,
      duration_ms: durationMs || 0,
    });
  }

  /** Trace an error */
  async traceError(agentName: string, errorMessage: string, errorType?: string): Promise<Record<string, unknown>> {
    return this.send({
      session_id: this.sessionId,
      session_name: this.sessionName,
      agent_name: agentName,
      step_type: 'error',
      status: 'error',
      error_message: errorMessage,
      error_type: errorType || 'Error',
      duration_ms: 0,
    });
  }

  /** End the trace session */
  async end(status: string = 'completed'): Promise<Record<string, unknown>> {
    return this.send({ session_id: this.sessionId, status }, 'end');
  }

  // ─── OpenAI Client Wrapper ──────────────────────────────────────────

  /**
   * Wrap an OpenAI client instance to auto-trace all chat completions.
   * Works with the `openai` npm package.
   */
  wrapOpenAI<T>(client: T, agentName: string = 'Agent'): T {
    const traceLLMCall = this.traceLLMCall.bind(this);
    const traceError = this.traceError.bind(this);
    const c = client as Record<string, unknown>;

    if (c.chat && typeof c.chat === 'object') {
      const chat = c.chat as Record<string, unknown>;
      if (chat.completions && typeof chat.completions === 'object') {
        const completions = chat.completions as Record<string, unknown>;
        const originalCreate = completions.create as (...args: unknown[]) => Promise<unknown>;

        completions.create = async function (...args: unknown[]) {
          const start = Date.now();
          try {
            const response = await originalCreate.apply(this, args) as Record<string, unknown>;
            const durationMs = Date.now() - start;

            const kwargs = (args[0] || {}) as Record<string, unknown>;
            const messages = (kwargs.messages || []) as Array<Record<string, unknown>>;
            let userPrompt = '';
            let systemPrompt = '';
            for (const msg of messages) {
              const rawContent = msg.content;
              const textContent = typeof rawContent === 'string'
                ? rawContent
                : Array.isArray(rawContent)
                  ? rawContent.map((b: Record<string, unknown>) => (b.text as string) || '').join(' ')
                  : String(rawContent ?? '');
              if (msg.role === 'user') userPrompt = textContent;
              if (msg.role === 'system') systemPrompt = textContent;
            }

            let responseText = '';
            const choices = response.choices as Array<Record<string, unknown>> | undefined;
            if (choices && choices[0]) {
              const message = choices[0].message as Record<string, string> | undefined;
              if (message) responseText = message.content || '';
            }

            let tokens: TokenUsage | undefined;
            const usage = response.usage as Record<string, number> | undefined;
            if (usage) {
              tokens = {
                prompt_tokens: usage.prompt_tokens || 0,
                completion_tokens: usage.completion_tokens || 0,
                total_tokens: usage.total_tokens || 0,
              };
            }

            const actualModel = (kwargs.model as string) || (response.model as string) || 'unknown';
            const modelLower = actualModel.toLowerCase();
            let provider = 'openai';
            if (modelLower.includes('grok')) provider = 'xai';
            else if (modelLower.includes('deepseek')) provider = 'deepseek';
            else if (
              modelLower.includes('claude') ||
              modelLower.includes('sonnet') ||
              modelLower.includes('opus') ||
              modelLower.includes('haiku') ||
              modelLower.includes('mythos') ||
              modelLower.includes('fable')
            ) provider = 'anthropic';
            else if (
              modelLower.includes('gemini') ||
              modelLower.includes('carbon') ||
              modelLower.includes('neon') ||
              modelLower.includes('hydrogen') ||
              modelLower.includes('argon')
            ) provider = 'google';
            else if (
              modelLower.includes('llama-4') ||
              modelLower.includes('llama4') ||
              modelLower.includes('muse-ember')
            ) provider = 'meta';
            else if (modelLower.includes('terra') || modelLower.includes('luna') || modelLower.includes('astra')) provider = 'openai';

            await traceLLMCall({
              agentName,
              model: actualModel,
              provider,
              prompt: userPrompt,
              systemPrompt,
              response: responseText,
              temperature: kwargs.temperature as number | undefined,
              tokens,
              durationMs,
            });

            return response;
          } catch (err) {
            await traceError(agentName, String(err));
            throw err;
          }
        };
      }
    }

    return client;
  }

  // ─── Anthropic (Claude) Client Wrapper ──────────────────────────────

  /**
   * Wrap an Anthropic client to auto-trace all messages.create() calls.
   * Works with the `@anthropic-ai/sdk` npm package (sync and async).
   *
   * @example
   * ```typescript
   * import Anthropic from '@anthropic-ai/sdk';
   * const claude = lens.wrapAnthropic(new Anthropic(), 'ClaudeAgent');
   * const msg = await claude.messages.create({
   *   model: 'claude-sonnet-5-5',
   *   max_tokens: 1024,
   *   messages: [{ role: 'user', content: 'Hello Claude' }],
   * });
   * ```
   */
  wrapAnthropic<T>(client: T, agentName: string = 'Agent'): T {
    const traceLLMCall = this.traceLLMCall.bind(this);
    const traceToolCall = this.traceToolCall.bind(this);
    const traceError = this.traceError.bind(this);
    const c = client as Record<string, unknown>;

    if (c.messages && typeof c.messages === 'object') {
      const messages = c.messages as Record<string, unknown>;
      const originalCreate = messages.create as (...args: unknown[]) => Promise<unknown>;

      messages.create = async function (...args: unknown[]) {
        const start = Date.now();
        try {
          const response = await originalCreate.apply(this, args) as Record<string, unknown>;
          const durationMs = Date.now() - start;

          const kwargs = (args[0] || {}) as Record<string, unknown>;
          const inputMessages = (kwargs.messages || []) as Array<Record<string, unknown>>;

          // Extract prompts
          let userPrompt = '';
          for (const msg of inputMessages) {
            if (msg.role === 'user') {
              const content = msg.content;
              if (typeof content === 'string') {
                userPrompt = content;
              } else if (Array.isArray(content)) {
                userPrompt = content
                  .map((b: Record<string, unknown>) => (b.text as string) || '')
                  .join(' ');
              }
            }
          }

          // System prompt can be string or array
          let systemPrompt = '';
          const sys = kwargs.system;
          if (typeof sys === 'string') {
            systemPrompt = sys;
          } else if (Array.isArray(sys)) {
            systemPrompt = sys
              .map((b: Record<string, unknown>) => (b.text as string) || '')
              .join(' ');
          }

          // Extract response text
          let responseText = '';
          const contentBlocks = response.content as Array<Record<string, unknown>> | undefined;
          if (contentBlocks) {
            const textParts: string[] = [];
            for (const block of contentBlocks) {
              if (block.type === 'text' && block.text) {
                textParts.push(block.text as string);
              } else if (block.type === 'tool_use') {
                textParts.push(`[tool_use: ${block.name || 'unknown'}]`);
                // Also trace the tool call separately
                await traceToolCall({
                  agentName,
                  toolName: (block.name as string) || 'unknown',
                  toolInput: (block.input as Record<string, unknown>) || {},
                  durationMs: 0,
                });
              }
            }
            responseText = textParts.join('\n');
          }

          // Extract token usage
          let tokens: TokenUsage | undefined;
          const usage = response.usage as Record<string, number> | undefined;
          if (usage) {
            const cacheRead = usage.cache_read_input_tokens || 0;
            const cacheCreation = usage.cache_creation_input_tokens || 0;
            const inputTokens = (usage.input_tokens || 0) + cacheRead + cacheCreation;
            const outputTokens = usage.output_tokens || 0;
            tokens = {
              prompt_tokens: inputTokens,
              completion_tokens: outputTokens,
              total_tokens: inputTokens + outputTokens,
              ...(cacheRead > 0 ? { cache_read_input_tokens: cacheRead } : {}),
              ...(cacheCreation > 0 ? { cache_creation_input_tokens: cacheCreation } : {}),
            };
          }

          await traceLLMCall({
            agentName,
            model: (kwargs.model as string) || (response.model as string) || 'unknown',
            provider: 'anthropic',
            prompt: userPrompt,
            systemPrompt,
            response: responseText,
            temperature: kwargs.temperature as number | undefined,
            tokens,
            durationMs,
          });

          return response;
        } catch (err) {
          await traceError(agentName, String(err));
          throw err;
        }
      };
    }

    return client;
  }

  // ─── Google Gemini Client Wrapper ───────────────────────────────────

  /**
   * Wrap a Google Gemini client (`@google/genai` GoogleGenAI) or legacy GenerativeModel
   * to auto-trace generateContent() calls.
   */
  wrapGoogle<T>(clientOrModel: T, agentName: string = 'Agent'): T {
    const traceLLMCall = this.traceLLMCall.bind(this);
    const traceError = this.traceError.bind(this);
    const m = clientOrModel as Record<string, unknown>;

    // Modern @google/genai SDK: ai.models.generateContent({ model, contents })
    if (m.models && typeof m.models === 'object') {
      const models = m.models as Record<string, unknown>;
      if (typeof models.generateContent === 'function') {
        const originalGenerate = models.generateContent as (params: Record<string, unknown>) => Promise<unknown>;
        models.generateContent = async function (params: Record<string, unknown>) {
          const start = Date.now();
          try {
            const response = await originalGenerate.apply(this, [params]) as Record<string, unknown>;
            const durationMs = Date.now() - start;

            const modelName = String(params?.model || 'gemini-unknown').replace(/^models\//, '');
            const contents = params?.contents;
            const prompt = typeof contents === 'string'
              ? contents
              : Array.isArray(contents)
                ? contents.map(String).join(' ')
                : contents != null
                  ? JSON.stringify(contents).substring(0, 500)
                  : '';

            let responseText = '';
            if (typeof response.text === 'string') {
              responseText = response.text;
            } else if (typeof response.text === 'function') {
              responseText = (response.text as () => string)();
            }

            let tokens: TokenUsage | undefined;
            const usageMetadata = response.usageMetadata as Record<string, number> | undefined;
            if (usageMetadata) {
              const promptTokens = usageMetadata.promptTokenCount || 0;
              const completionTokens = usageMetadata.candidatesTokenCount || 0;
              const totalTokens = usageMetadata.totalTokenCount || (promptTokens + completionTokens);
              tokens = { prompt_tokens: promptTokens, completion_tokens: completionTokens, total_tokens: totalTokens };
            }

            await traceLLMCall({
              agentName,
              model: modelName,
              provider: 'google',
              prompt,
              response: responseText,
              tokens,
              durationMs,
            });
            return response;
          } catch (err) {
            await traceError(agentName, String(err));
            throw err;
          }
        };
      }
      return clientOrModel;
    }

    if (typeof m.generateContent === 'function') {
      const originalGenerate = m.generateContent as (...args: unknown[]) => Promise<unknown>;
      const modelName = (m.model as string) || 'gemini-unknown';

      m.generateContent = async function (...args: unknown[]) {
        const start = Date.now();
        try {
          const response = await originalGenerate.apply(this, args) as Record<string, unknown>;
          const durationMs = Date.now() - start;

          // Extract prompt
          let prompt = '';
          if (args[0]) {
            if (typeof args[0] === 'string') {
              prompt = args[0];
            } else if (Array.isArray(args[0])) {
              prompt = args[0].map(String).join(' ');
            } else {
              prompt = JSON.stringify(args[0]).substring(0, 500);
            }
          }

          // Extract response text
          let responseText = '';
          const respObj = response.response as Record<string, unknown> | undefined;
          if (respObj && typeof respObj.text === 'function') {
            try {
              responseText = (respObj.text as () => string)();
            } catch {
              responseText = '';
            }
          }

          // Extract token usage
          let tokens: TokenUsage | undefined;
          const usageMetadata = (respObj?.usageMetadata || response.usageMetadata) as Record<string, number> | undefined;
          if (usageMetadata) {
            const promptTokens = usageMetadata.promptTokenCount || 0;
            const completionTokens = usageMetadata.candidatesTokenCount || 0;
            const totalTokens = usageMetadata.totalTokenCount || (promptTokens + completionTokens);
            tokens = {
              prompt_tokens: promptTokens,
              completion_tokens: completionTokens,
              total_tokens: totalTokens,
            };
          }

          await traceLLMCall({
            agentName,
            model: modelName.replace('models/', ''),
            provider: 'google',
            prompt,
            response: responseText,
            tokens,
            durationMs,
          });

          return response;
        } catch (err) {
          await traceError(agentName, String(err));
          throw err;
        }
      };
    }

    return clientOrModel;
  }

  // ─── SSE Stream Connection ──────────────────────────────────────────

  /** Subscribe to real-time trace events via SSE using native fetch streaming */
  connectStream(onEvent: (event: string, data: unknown) => void): () => void {
    const controller = new AbortController();
    const headers: Record<string, string> = { Accept: 'text/event-stream' };
    if (this.apiKey) {
      headers['Authorization'] = `Bearer ${this.apiKey}`;
    }

    const subscribedEvents = new Set(['step:new', 'session:new', 'session:end', 'session:update']);

    const dispatchBlock = (block: string) => {
      let eventName = 'message';
      const dataLines: string[] = [];

      for (const rawLine of block.split(/\r?\n/)) {
        if (!rawLine || rawLine.startsWith(':')) continue;
        const colonIdx = rawLine.indexOf(':');
        const field = colonIdx === -1 ? rawLine : rawLine.slice(0, colonIdx);
        let value = colonIdx === -1 ? '' : rawLine.slice(colonIdx + 1);
        if (value.startsWith(' ')) value = value.slice(1);

        if (field === 'event') {
          eventName = value;
        } else if (field === 'data') {
          dataLines.push(value);
        }
      }

      if (dataLines.length === 0 || !subscribedEvents.has(eventName)) return;
      const rawData = dataLines.join('\n');
      try {
        onEvent(eventName, JSON.parse(rawData));
      } catch {
        onEvent(eventName, rawData);
      }
    };

    (async () => {
      try {
        const resp = await fetch(`${this.serverUrl}/api/stream`, {
          method: 'GET',
          headers,
          signal: controller.signal,
        });
        if (!resp.ok || !resp.body) {
          throw new Error(`HTTP ${resp.status} ${resp.statusText}`);
        }

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        try {
          while (!controller.signal.aborted) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            const blocks = buffer.split(/\r?\n\r?\n/);
            buffer = blocks.pop() ?? '';
            for (const block of blocks) {
              if (block.trim()) dispatchBlock(block);
            }
          }
          buffer += decoder.decode();
          if (buffer.trim()) {
            dispatchBlock(buffer);
          }
        } finally {
          reader.releaseLock();
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          console.warn(`AgentLens stream failed: ${err}`);
        }
      }
    })();

    return () => {
      controller.abort();
    };
  }

  /** Get the session ID */
  getSessionId(): string {
    return this.sessionId;
  }
}

export default AgentLens;
