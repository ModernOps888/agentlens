<div align="center">

# 🔍 AgentLens (v1.4.2)

### AI Agent Debugger & Replay Inspector

**Chrome DevTools for AI Agents.** Capture, replay, and inspect every LLM call, tool invocation, and decision in your multi-agent workflows.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Release](https://img.shields.io/badge/Release-v1.4.2-emerald)](package.json)
[![Next.js](https://img.shields.io/badge/Next.js-16.5.3-black)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue)](https://typescriptlang.org)

---

**The Problem:** Multi-agent AI systems are hard to inspect. When an agent fails, burns money in a loop, or makes a bad decision, you need to see *why*.

**The Solution:** AgentLens captures every step and lets you replay, inspect, and debug the entire execution with a timeline scrubber.

</div>

<p align="center">
  <img src="docs/hero-inspector.png" alt="AgentLens Inspector" width="100%">
</p>

<p align="center">
  <img src="docs/hero-cost-dashboard.png" alt="AgentLens Cost Dashboard" width="49%">
  <img src="docs/anomaly-detection.png" alt="AgentLens Budget Alerts & Anomaly Detection" width="49%">
</p>

<p align="center">
  <img src="docs/compare-view.png" alt="AgentLens Run Comparison" width="49%">
  <img src="docs/search-filter.png" alt="AgentLens Search & Filter" width="49%">
</p>

---

## ✨ Features

### 🎬 Post-Hoc Timeline Replay & Stepper
Scrub and step through your agent's captured execution timeline (read-only post-hoc inspection; does not pause live agents or fork/re-execute checkpoints). Click any step to inspect the full prompt, response, tokens, cost, and decision rationale.

### 💰 Cost Dashboard
Real-time token and cost tracking per agent, per step, and per model (including Anthropic `cache_read_input_tokens` at 0.1x and `cache_creation_input_tokens` at 1.25x input rate) so you know where your budget is going.

### 🚨 Anomaly Detection (Passive Heuristics)
`TraceStore` automatically evaluates three passive heuristics on ingested steps:
- **Repeated prompts (`repeated_prompt`)**: >85% Jaccard or SimHash similarity against the previous `llm_call` prompt from the same agent (skipping intervening tool calls to catch `llm_call -> tool_call -> llm_call` loops)
- **High step cost (`high_cost`)**: Single-step cost exceeding `$0.05` (warning) or `$0.20` (critical)
- **Empty responses (`empty_response`)**: `llm_call` step where the model returned an empty response

*(Built-in demo traces also include illustrative `infinite_loop`, token escalation, and halt step examples for UI showcase purposes; live `TraceStore` is a passive observer and does not automatically halt running agents.)*

### 🔌 MCP Inspector
Dedicated panel for Model Context Protocol tool invocations. See which MCP servers were called, with what parameters, and what they returned.

### 🎨 Multi-Agent Visualization
Color-coded agent badges, agent flow trees, and per-agent cost breakdowns.

### ▶️ Playback Controls
Play, pause, step forward, or reset through the timeline, or trigger a live-stream replay of captured steps.

---

## 🚀 Quick Start

```bash
git clone https://github.com/ModernOps888/agentlens.git
cd agentlens
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The app ships with built-in demo data showing:
1. **Successful workflow**: A 5-agent LinkedIn blog post pipeline (Orchestrator -> Researcher -> Writer -> Editor -> Publisher)
2. **Failed workflow (demo trace)**: An illustrative coding agent trace showing a fix-test loop scenario and simulated halt step

### 🔗 Connect Your Agents (Python SDK)

```bash
pip install requests
```

```python
from agentlens import AgentLens

# Start a trace session
lens = AgentLens(session_name="My Agent Pipeline")

# Option A: Wrap OpenAI (automatic tracing)
from openai import OpenAI
client = lens.wrap_openai(OpenAI(), agent_name="MyAgent")
response = client.chat.completions.create(model="gpt-6.3-astra", messages=[...])

# Option B: Wrap Anthropic (Claude)
from anthropic import Anthropic
client = lens.wrap_anthropic(Anthropic(), agent_name="ClaudeAgent")
response = client.messages.create(model="claude-sonnet-5-5", max_tokens=1024, messages=[...])

# Option C: Wrap Google Gemini (google-genai SDK)
from google import genai
gemini_client = lens.wrap_google(genai.Client(), agent_name="GeminiAgent")
response = gemini_client.models.generate_content(model="gemini-4-carbon", contents="Explain quantum computing")

# Option D: Wrap Ollama (local LLMs, raw HTTP)
ollama = lens.wrap_ollama(agent_name="LocalLLM")
response = ollama.chat(model="llama3", messages=[{"role": "user", "content": "Hello!"}])

# Option E: Wrap LiteLLM (any provider)
import litellm
litellm.callbacks = [lens.wrap_litellm(agent_name="MultiModel")]

# Option F: Manual tracing
lens.trace_llm_call(
    agent_name="Researcher",
    model="gpt-6.3-astra",
    prompt="Research this topic...",
    response="Here are the findings...",
    tokens={"prompt_tokens": 150, "completion_tokens": 200, "total_tokens": 350},
)

# Trace tool calls, MCP invocations, agent spawns, decisions, errors
lens.trace_tool_call(agent_name="Coder", tool_name="file_read", tool_input={"path": "main.py"})
lens.trace_mcp_call(agent_name="Agent", server_name="web-search", tool_name="search", params={"q": "..."})
lens.trace_agent_spawn(parent_agent="Orchestrator", spawned_agent="Writer")
lens.trace_decision(agent_name="Orchestrator", reason="Quality score 9/10, proceeding")
lens.trace_error(agent_name="Coder", error_message="Test failed: assertion error")

lens.end()  # Mark session complete
```

> **Note (Install from GitHub Only):** Copy `sdk/python/agentlens.py` into your project or add `sdk/python` to your Python path (and build `sdk/node` locally from this repository for Node/TypeScript). Do **not** run `pip install agentlens`, `pip install agentlens-sdk`, or `npm install agentlens-sdk`: those unscoped package names on PyPI and npm belong to unrelated third-party projects.
>
> **Auth & Security:** The SDK sends traces to `http://localhost:3000/api/ingest` by default. Set `AGENTLENS_API_KEY` on the server and pass `api_key=...` (or set `AGENTLENS_API_KEY` in your client/MCP environment) to require `Authorization: Bearer <key>` or `x-api-key` authentication on both read (`GET`) and write (`POST`) API routes (`/api/stream` also supports `?api_key=` for browser `EventSource`). All JSON `POST` routes require `Content-Type: application/json`.

### 🛠️ REST API (any language)

```bash
# Send a trace step
curl -X POST http://localhost:3000/api/ingest \
  -H "Content-Type: application/json" \
  -d '{"session_id":"my-session","session_name":"Test","agent_name":"Agent1","step_type":"llm_call","model":"gpt-6.3-astra","prompt":"Hello","response":"Hi there"}'

# End a session
curl -X POST "http://localhost:3000/api/ingest?action=end" \
  -H "Content-Type: application/json" \
  -d '{"session_id":"my-session","status":"completed"}'

# Get all live sessions
curl http://localhost:3000/api/sessions?mode=live
```

---

## 🏗️ Architecture

```
┌────────────────────────────────────────────────────────┐
│                       AgentLens                        │
│                                                        │
│  ┌──────────────┐   ┌──────────────┐   ┌────────────┐ │
│  │  SDK / REST  │──▶│  Next.js App │──▶│ TraceStore │ │
│  │  (/api/ingest│   │  Router API  │   │ (.data/    │ │
│  │  + SSE)      │   │  + Guard     │   │ sessions.  │ │
│  └──────────────┘   └──────────────┘   │ json)      │ │
│         ↑                   │          └────────────┘ │
│  ┌──────────────┐           ▼                         │
│  │ Your AI      │   ┌──────────────┐                  │
│  │ Agent Code   │   │  Web UI      │                  │
│  └──────────────┘   │  (Timeline   │                  │
│                     │  Replay)     │                  │
│                     └──────────────┘                  │
└────────────────────────────────────────────────────────┘
```

### Tech Stack

| Component | Technology |
|:----------|:-----------|
| **Frontend** | Next.js 16.5 + React 19.3 + TypeScript |
| **Styling** | Vanilla CSS (dark mode, glassmorphism) |
| **Storage** | In-memory `TraceStore` with debounced atomic JSON persistence (`.data/sessions.json`) |
| **Streaming** | Server-Sent Events (`/api/stream`) |
| **Fonts** | Inter + JetBrains Mono |

---

## 📊 Supported Providers & Models (December 2026)

| Provider | Models | Auto-Wrap | Cost Tracking |
|:---------|:-------|:----------|:-------------|
| **OpenAI** | GPT-6.3 Astra, GPT-6.2 Astra, GPT-6.2 Sol, GPT-6.1 Terra, GPT-6 Luna | `wrap_openai()` | ✅ |
| **Anthropic** | Claude Mythos 5.2, Claude Fable 5.2, Claude Opus 5.5, Claude Sonnet 5.5, Claude Haiku 5.5 | `wrap_anthropic()` | ✅ |
| **Google** | Gemini 4 Carbon, Gemini 4 Neon, Gemini 4 Hydrogen, Gemini 3.8 Flash / Live / Flash-Lite (Gemini 4 Argon retiring Dec 15, 2026 -> Carbon) | `wrap_google()` | ✅ |
| **DeepSeek** | DeepSeek V4 Pro, DeepSeek Flash | `wrap_openai()` / LiteLLM | ✅ |
| **xAI** | Grok 4.7, Grok 4.7 Heavy, Grok 4.7 Mini | `wrap_openai()` / LiteLLM | ✅ |
| **Meta / Open** | Llama 4 Maverick, Llama 4 Scout, Mistral Large 4, Mistral Small 4, Qwen4 Max, Kimi K3.1 Pro | `wrap_openai()` / LiteLLM | ✅ |
| **Ollama / Local** | Llama 3.3, DeepSeek, Qwen 2.5-Coder, Mistral | `wrap_ollama()` | ✅ (free) |
| **LiteLLM** | Any provider via LiteLLM proxy | `wrap_litellm()` | ✅ |
| **Custom** | Any OpenAI-compatible API | Manual | ✅ (configurable) |

---

## 🔌 Ecosystem: MCPlex & The Forge

AgentLens is part of a modular agentic development stack:
- **[MCPlex](https://github.com/ModernOps888/mcplex)** = **Execution & Gateway Layer** (routes, secures, rate-limits, and caches MCP tools)
- **AgentLens** = **Observability & Debugging Layer** (traces, debugs, replays, token cost tracking, and anomaly detection)
- **[The Forge](https://github.com/ModernOps888/the-forge)** = **Multi-Agent Code Evolution** (competes frontier LLMs against each other through a JIT compiler judge)

Enable the bridge in MCPlex's `mcplex.toml`:

```toml
[agentlens]
enabled = true
url = "http://127.0.0.1:3000/api/ingest"
session_name = "MCPlex Gateway"
```

Every tool call through MCPlex appears as a traced step in AgentLens's timeline. Both tools work independently; the bridge is opt-in.

---

## 💻 IDE Integration (MCP Server)

AgentLens exposes an MCP server so IDE agents (Antigravity, Claude Code, Cursor, Windsurf) can query traces:

```json
{
  "mcpServers": {
    "agentlens": {
      "command": "node",
      "args": ["path/to/agentlens/src/mcp-server-entry.mts"],
      "env": { "AGENTLENS_URL": "http://127.0.0.1:3000", "AGENTLENS_API_KEY": "" }
    }
  }
}
```

**Available tools:**

| Tool | Description |
|------|-------------|
| `agentlens_list_sessions` | List recent sessions with cost and anomaly summary |
| `agentlens_get_session` | Full session with all steps |
| `agentlens_search_traces` | Cross-session search by text, agent, type |
| `agentlens_get_anomalies` | All detected anomalies |
| `agentlens_get_cost_summary` | Cost breakdown by agent, model, and provider |

---

## 🐳 Docker

```bash
# Run AgentLens standalone
docker build -t agentlens .
docker run -p 3000:3000 agentlens

# Run AgentLens + MCPlex together
docker-compose up
```

---

## 🔍 Use Cases

- **Debug failing agents**: See where and why an agent went wrong
- **Optimize costs**: Find expensive agents and reduce token usage
- **Detect loops**: Spot repeated-prompt loops across tool calls before they burn your budget
- **Compare runs**: Diff successful vs failed executions side-by-side
- **Audit workflows**: Full trace of every decision for compliance and review
- **Demo & showcase**: Clean UI for presenting your agent architecture

---

## 🗺️ Roadmap

- [x] Run comparison (diff view) ✅
- [x] Export traces to JSON ✅
- [x] Search & filter timeline ✅
- [x] Keyboard shortcuts ✅
- [x] OpenTelemetry export format ✅
- [x] Budget alerts & cost projections ✅
- [x] Live streaming simulation ✅
- [x] Python SDK & REST API ✅
- [x] Real-time trace streaming (SSE) ✅
- [x] LangGraph / CrewAI / AutoGen framework adapters ✅
- [x] Team collaboration (cryptographic share links with 7-day TTL) ✅
- [x] VS Code extension ✅
- [ ] Public npm / PyPI SDK distribution (install locally from this GitHub repo via `sdk/node` and `sdk/python`; do **not** install unrelated third-party `agentlens-sdk` on npm or `agentlens` / `agentlens-sdk` on PyPI)
- [x] Anthropic (Claude) auto-tracing ✅
- [x] Google (Gemini `google-genai`) auto-tracing ✅
- [x] Ollama local LLM tracing ✅
- [x] LiteLLM universal proxy tracing ✅
- [x] Google ADK adapter ✅
- [x] MCPlex integration bridge ✅
- [x] MCP server for IDE agents ✅
- [x] Cross-session search API ✅
- [x] Docker & docker-compose ✅
- [x] Async Python SDK (aiohttp) ✅

---

## Known Limitations

- **Post-Hoc Timeline Stepping (Read-Only):** AgentLens records completed trace steps and lets you scrub, filter, diff, and step through the captured timeline in the UI. It does not snapshot Python/Node interpreter state, pause live agents at breakpoints, or fork/re-execute LLM calls from an intermediate step.
- **Passive Anomaly Heuristics (No Automatic Agent Halting):** `TraceStore` actively flags `repeated_prompt` (>85% Jaccard/SimHash similarity against the previous `llm_call` from the same agent), `high_cost` (>$0.05 warning / >$0.20 critical), and `empty_response`. AgentLens is a passive observer and does not automatically terminate running agents; `infinite_loop`, token escalation, and halt steps in the built-in failed demo session are illustrative UI examples only.
- **Third-Party Registry Name Collisions:** Unscoped `agentlens-sdk` on npm and `agentlens` / `agentlens-sdk` on PyPI are owned by unrelated third parties. Always install the Node (`sdk/node`) and Python (`sdk/python`) SDKs directly from this GitHub repository (`git clone` or local path).
- **Local-First Single-Node Storage:** Traces persist to a local JSON file (`.data/sessions.json`, configurable via `AGENTLENS_DATA_DIR`) with configurable TTL (default 24h), session cap (default 100), step cap (default 500), and payload truncation (default 2,000 chars). Designed for local development and single-instance inspection, not multi-writer clusters.
- **Network Exposure & Auth:** When running beyond `127.0.0.1`, always configure `AGENTLENS_API_KEY` so all read, stream, and write API routes require authentication, as trace payloads can contain raw prompts, system instructions, and tool outputs.

---

## 🤝 Contributing

Contributions are welcome. Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

---

## 📄 License

MIT License. See [LICENSE](LICENSE) for details.

## 🔧 Recent Changes

### v1.4.2 (Next.js 16.5.3 Security Release, Read/SSE Auth, SDK & Webview Hardening)
- **Next.js 16.5.3 & OSV Dependency Remediation**: Upgraded `next` and `eslint-config-next` to `16.5.3` (`0` npm audit vulnerabilities across root, `sdk/node`, and `vscode-extension`), raised Python SDK dependency floors to `requests>=2.34.2` and `aiohttp>=3.14.5`, enabled GitHub Private Vulnerability Reporting, and added [SECURITY.md](SECURITY.md) and [CHANGELOG.md](CHANGELOG.md).
- **Read/SSE Auth, CSRF & Storage Bounds**: Extended `AGENTLENS_API_KEY` verification to read and SSE routes (`authorizeRead`), blocked non-JSON POST CSRF with `415`, capped `TraceStore` share tokens at `1,000` with `0700`/`0600` disk permissions, and clamped upper bounds on `POST /api/storage`.
- **SDKs, VS Code Webview, Cache Billing & UI Share Flow**: Enabled loopback `vscode-webview://` SSE CORS and CSP `frame-ancestors`, packaged `sdk/python` for editable install, implemented native `fetch` SSE in the Node SDK, wired the UI Share button to `/api/share`, billed Anthropic cache tokens accurately (`0.1x` read / `1.25x` creation), and scoped MCP queries to `?mode=live`.

### v1.4.1 (December 2026 Vendor Pricing & SDK Alignment)
- **Dec 14, 2026 Vendor Pricing Alignment**: Updated `MODEL_PRICING` across OpenAI, Anthropic, Google Gemini, DeepSeek, xAI Grok, Mistral, Kimi, Qwen4, and replaced `muse-spark-1.3` with `muse-ember-1.1` across `types.ts`, Node SDK, and Python SDK.
- **Demo & Example Calibration**: Aligned `demo-data.ts` step costs (removing `temperature` on `claude-sonnet-5-5`) and updated Python SDK examples to `gpt-6.2-sol` and `gpt-6.3-astra`.

### v1.4.0 (December 2026 Security, Model Horizon & UI Hardening)
- **CVE & Dependency Cleanup**: Removed 5 unused packages (`better-sqlite3`, `express`, `http-proxy`, `uuid`, `ws`), upgraded `next` to `16.5.1` and `react` / `react-dom` to `19.3.1`, and verified zero `npm audit` vulnerabilities across root, `sdk/node`, and `vscode-extension`.
- **Security Hardening**: Fixed stored CSS/XSS injection via validated hex colors and CSS variables, fixed VS Code webview URL sanitization and `openExternal` allowlisting, added CSP / `X-Frame-Options: DENY` / `X-Content-Type-Options: nosniff` headers in `next.config.ts`, added payload size caps and optional `AGENTLENS_API_KEY` bearer guard on mutating endpoints, and replaced predictable share tokens with cryptographic 7-day TTL tokens plus `/shared/[token]` rendering.
- **December 2026 Models & SDKs**: Updated `MODEL_PRICING`, deterministic `demo-data.ts` (eliminating SSR hydration drift), Python SDK (`google-genai` migration + `carbon`/`neon`/`hydrogen`/`terra`/`luna`/`mythos`/`fable`/`llama-4` detection), and Node SDK.
- **UI, MCP & CI**: Fixed live-stream replay slicing and timer cleanup, guarded zero-token `NaN%` and empty-agent `-Infinity`, added click-outside handling on Export menu, updated MCP server to query `/api/sessions` with `AbortSignal.timeout`, and added `tests/core.test.mjs`, `.github/workflows/ci.yml`, and `CONTRIBUTING.md`.

### v1.3 (October 2026 Frontier Model Horizon & Core Hardening)
- **October 2026 Frontier Pricing Matrix**: Added full pricing entries and normalized cost calculation (6-decimal precision, provider/tag/date-suffix stripping).
- **Provider Detection & SDK Hardening**: Upgraded Python & Node.js SDK provider detection, Anthropic prompt-cache token accounting, multimodal content coercion, and framework adapters (LangGraph, AutoGen, CrewAI, Google ADK).
- **TraceStore & Real-Time UI Streaming**: Fixed anomaly retention ordering before step limits, per-agent loop detection, sampling gate ordering, global Next.js singleton caching, and live SSE streaming in the dashboard.

---

<div align="center">

**Built with ❤️ for the AI agent community**

*If this tool saved you from a $47 infinite loop, consider giving it a ⭐*

</div>

---

## Security

Please report suspected vulnerabilities privately via [GitHub Private Vulnerability Reporting](https://github.com/ModernOps888/agentlens/security/advisories/new) rather than public issues. Supported versions and local ingest/dashboard boundaries are documented in [SECURITY.md](SECURITY.md).

---

## Interactive Live Showcase & Infinity Tech Stack Ecosystem

- **AgentLens Interactive Live Showcase & Timeline Replay Simulator:** [https://infinitytechstack.uk/agentlens](https://infinitytechstack.uk/agentlens)
- **Companion MCP Gateway & Bridge:** [MCPlex Gateway](https://infinitytechstack.uk/mcplex) · [PulseBridge IDE Companion](https://infinitytechstack.uk/pulsebridge) · [CostForge LLM FinOps](https://infinitytechstack.uk/api-calculator)
- **Free Companion Courses:** [AI Agents Academy](https://infinitytechstack.uk/agents-academy) · [MCP Academy](https://infinitytechstack.uk/mcp)
