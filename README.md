<div align="center">

# 🔍 AgentLens

### AI Agent Debugger & Replay Inspector

**Chrome DevTools for AI Agents.** Capture, replay, and inspect every LLM call, tool invocation, and decision in your multi-agent workflows.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue)](https://typescriptlang.org)

---

**🎯 The Problem:** Multi-agent AI systems are a black box. When an agent fails, burns money in a loop, or makes a bad decision — you have no way to see *why*.

**💡 The Solution:** AgentLens captures every step and lets you replay, inspect, and debug the entire execution like a video player with a timeline scrubber.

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

### 🎬 Time-Travel Replay
Scrub through your agent's entire execution timeline. Click any step to see exactly what happened — the full prompt, response, tokens, cost, and decision rationale.

### 💰 Cost Dashboard  
Real-time token & cost tracking per agent, per step, per model. Know exactly where your money is going.

### 🚨 Anomaly Detection
Automatic detection of:
- **Infinite loops** — Agent stuck in fix→test→fail cycles
- **Token escalation** — Context window growing out of control
- **Repeated prompts** — 85%+ similarity with previous prompts
- **Empty responses** — Model returned nothing useful

### 🔌 MCP Inspector
Dedicated panel for Model Context Protocol tool invocations. See which MCP servers were called, with what params, and what they returned.

### 🎨 Multi-Agent Visualization
Color-coded agent badges, agent flow trees, and per-agent cost breakdowns. See your entire orchestration at a glance.

### ▶️ Playback Controls
Play, pause, step forward, reset. Scrub through the timeline like a video player.

---

## 🚀 Quick Start

```bash
git clone https://github.com/ModernOps888/agentlens.git
cd agentlens
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) — the app ships with built-in demo data showing:
1. **Successful workflow**: A 5-agent LinkedIn blog post pipeline (Orchestrator → Researcher → Writer → Editor → Publisher)
2. **Failed workflow**: A coding agent caught in an infinite fix-test loop with automatic halt

### 🔗 Connect Your Agents (Python SDK)

```bash
pip install requests
```

```python
from agentlens import AgentLens

# Start a trace session  
lens = AgentLens(session_name="My Agent Pipeline")

# Option A: Wrap OpenAI (automatic tracing — zero code changes)
from openai import OpenAI
client = lens.wrap_openai(OpenAI(), agent_name="MyAgent")
response = client.chat.completions.create(model="gpt-6-astra", messages=[...])
# ^ Every call is now traced in AgentLens!

# Option B: Wrap Anthropic (Claude)
from anthropic import Anthropic
client = lens.wrap_anthropic(Anthropic(), agent_name="ClaudeAgent")
response = client.messages.create(model="claude-sonnet-5-5", max_tokens=1024, messages=[...])

# Option C: Wrap Google Gemini
import google.generativeai as genai
model = lens.wrap_google(genai.GenerativeModel("gemini-3.8-flash"), agent_name="GeminiAgent")
response = model.generate_content("Explain quantum computing")

# Option D: Wrap Ollama (local LLMs — no package needed)
ollama = lens.wrap_ollama(agent_name="LocalLLM")
response = ollama.chat(model="llama3", messages=[{"role": "user", "content": "Hello!"}])

# Option E: Wrap LiteLLM (any provider via proxy)
import litellm
litellm.callbacks = [lens.wrap_litellm(agent_name="MultiModel")]

# Option F: Manual tracing
lens.trace_llm_call(
    agent_name="Researcher",
    model="gpt-6-astra",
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

> **Note:** Copy `sdk/python/agentlens.py` into your project, or add it to your Python path. The SDK sends traces to `http://localhost:3000/api/ingest` by default.

### 🛠️ REST API (any language)

```bash
# Send a trace step
curl -X POST http://localhost:3000/api/ingest \
  -H "Content-Type: application/json" \
  -d '{"session_id":"my-session","session_name":"Test","agent_name":"Agent1","step_type":"llm_call","model":"gpt-6-astra","prompt":"Hello","response":"Hi there"}'

# End a session
curl -X POST "http://localhost:3000/api/ingest?action=end" \
  -H "Content-Type: application/json" \
  -d '{"session_id":"my-session","status":"completed"}'

# Get all live sessions
curl http://localhost:3000/api/ingest
```

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────┐
│                  AgentLens                   │
│                                             │
│  ┌──────────┐  ┌──────────┐  ┌───────────┐ │
│  │  Proxy   │  │ Recorder │  │  Storage   │ │
│  │ (captures│→ │ (structs │→ │ (SQLite /  │ │
│  │  calls)  │  │  traces) │  │  JSON)     │ │
│  └──────────┘  └──────────┘  └───────────┘ │
│        ↑                          ↓         │
│  ┌──────────┐              ┌───────────┐   │
│  │ Your AI  │              │  Web UI    │   │
│  │ Agent    │              │ (Timeline  │   │
│  │ Code     │              │  Replay    │   │
│  └──────────┘              │  Inspector)│   │
│                            └───────────┘   │
└─────────────────────────────────────────────┘
```

### Tech Stack

| Component | Technology |
|:----------|:-----------|
| **Frontend** | Next.js 16 + React + TypeScript |
| **Styling** | Vanilla CSS (dark mode, glassmorphism) |
| **Storage** | SQLite + JSON |
| **Fonts** | Inter + JetBrains Mono |

---

## 📊 Supported Providers & Models

| Provider | Models | Auto-Wrap | Cost Tracking |
|:---------|:-------|:----------|:-------------|
| **OpenAI** | GPT-6 Astra, GPT-6.1 Sol, GPT-5.6 Sol / Terra / Luna, GPT-5.4, o3, o3-mini | `wrap_openai()` | ✅ |
| **Anthropic** | Claude Opus 5.5, Claude Sonnet 5.5, Claude Haiku 5.5, Claude Fable 5.1 | `wrap_anthropic()` | ✅ |
| **Google** | Gemini 4 Argon, Gemini 3.8 Pro, Gemini 3.8 Flash, Gemini 2.5 Pro/Flash | `wrap_google()` | ✅ |
| **DeepSeek** | DeepSeek V4 Pro, DeepSeek V3, DeepSeek R1 | `wrap_openai()` / LiteLLM | ✅ |
| **xAI** | Grok 4.7, Grok 4.6, Grok 4 | `wrap_openai()` / LiteLLM | ✅ |
| **Meta / Open** | Muse Spark 1.3, Llama 3.3 70B | `wrap_openai()` / LiteLLM | ✅ |
| **Ollama / Local** | Llama 3.3, DeepSeek, Qwen 2.5-Coder, Mistral | `wrap_ollama()` | ✅ (free) |
| **LiteLLM** | Any provider via LiteLLM proxy | `wrap_litellm()` | ✅ |
| **Custom** | Any OpenAI-compatible API | Manual | ✅ (configurable) |

---

## 🔌 Ecosystem: MCPlex & The Forge

AgentLens is part of a unified agentic development stack:
- **[MCPlex](https://github.com/ModernOps888/mcplex)** = **Execution & Gateway Layer** (routes, secures, rate-limits, and caches MCP tools with 70–90% token savings)
- **AgentLens** = **Observability & Debugging Layer** (traces, debugs, replays, token cost tracking, and anomaly detection)
- **[The Forge](https://github.com/ModernOps888/the-forge)** = **Multi-Agent Code Evolution** (competes frontier LLMs against each other through a JIT compiler judge)

Enable the bridge in MCPlex's `mcplex.toml`:

```toml
[agentlens]
enabled = true
url = "http://127.0.0.1:3000/api/ingest"
session_name = "MCPlex Gateway"
```

Every tool call through MCPlex now appears as a traced step in AgentLens's timeline. Both tools work 100% independently — the bridge is opt-in.

---

## 💻 IDE Integration (MCP Server)

AgentLens exposes an MCP server so IDE agents (Antigravity, Claude Code, Cursor, Windsurf) can query traces:

```json
{
  "mcpServers": {
    "agentlens": {
      "command": "node",
      "args": ["path/to/agentlens/src/mcp-server-entry.mts"],
      "env": { "AGENTLENS_URL": "http://127.0.0.1:3000" }
    }
  }
}
```

**Available tools:**

| Tool | Description |
|------|-------------|
| `agentlens_list_sessions` | List recent sessions with cost/anomaly summary |
| `agentlens_get_session` | Full session with all steps |
| `agentlens_search_traces` | Cross-session search by text, agent, type |
| `agentlens_get_anomalies` | All detected anomalies |
| `agentlens_get_cost_summary` | Cost breakdown by agent/model/provider |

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

- **Debug failing agents** — See exactly where and why an agent went wrong
- **Optimize costs** — Find expensive agents and reduce token usage
- **Detect loops** — Catch infinite fix→test→fail cycles before they burn your budget
- **Compare runs** — Diff successful vs failed executions side-by-side
- **Audit workflows** — Full trace of every decision for compliance and review
- **Demo & showcase** — Beautiful UI for showing off your agent architecture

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
- [x] Team collaboration (shared traces) ✅
- [x] VS Code extension ✅
- [x] npm package (`agentlens-sdk`) ✅
- [x] Anthropic (Claude) auto-tracing ✅
- [x] Google (Gemini) auto-tracing ✅
- [x] Ollama local LLM tracing ✅
- [x] LiteLLM universal proxy tracing ✅
- [x] Google ADK adapter ✅
- [x] MCPlex integration bridge ✅
- [x] MCP server for IDE agents ✅
- [x] Cross-session search API ✅
- [x] Docker & docker-compose ✅
- [x] Async Python SDK (aiohttp) ✅

---

## 🤝 Contributing

Contributions are welcome! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

---

## 📄 License

MIT License. See [LICENSE](LICENSE) for details.

## 🔧 Recent Changes

### v1.3 — October 2026 Frontier Model Horizon & Core Hardening
- **October 2026 Frontier Pricing Matrix** — Added full pricing entries and normalized cost calculation (6-decimal precision, provider/tag/date-suffix stripping) for GPT-6 Astra, GPT-6.1 Sol, Claude Opus 5.5, Claude Sonnet 5.5, Claude Haiku 5.5, Claude Fable 5.1, Gemini 4 Argon, Gemini 3.8 Pro/Flash, Grok 4.7, DeepSeek V4 Pro, and Meta Muse Spark 1.3.
- **Provider Detection & SDK Hardening** — Upgraded Python & Node.js SDK provider detection (`_detect_provider`), Anthropic prompt-cache token accounting, multimodal content coercion, and framework adapters (LangGraph, AutoGen, CrewAI, Google ADK).
- **TraceStore & Real-Time UI Streaming** — Fixed anomaly retention ordering before step limits, per-agent loop detection, sampling gate ordering, global Next.js singleton caching, and live SSE streaming in the dashboard.

### v1.1 — Hardening
- **MCP Error Recovery** — Malformed JSON or tool handler crashes now return JSON-RPC parse errors and log to stderr instead of silently dropping.
- **MCP Spec Compliance** — Added `resources/list` and `prompts/list` stubs, returning empty arrays instead of method-not-found errors.
- **Graceful Shutdown** — MCP server now handles `SIGINT`/`SIGTERM` signals for clean exit.
- **Cleanup Timer Lifecycle** — Added `destroy()` method to `TraceStore` that clears cleanup and persistence timers, preventing leaks on server shutdown.
- **Sampled-Out Session Pruning** — The `sampledOutSessions` Set is now bounded (auto-cleared at >10K entries), preventing unbounded memory growth.

---

<div align="center">

**Built with ❤️ for the AI agent community**

*If this tool saved you from a $47 infinite loop, consider giving it a ⭐*

</div>

---

## Interactive Live Showcase & Infinity Tech Stack Ecosystem

- **AgentLens Interactive Live Showcase & Time-Travel Replay Simulator:** [https://infinitytechstack.uk/agentlens](https://infinitytechstack.uk/agentlens)
- **Companion MCP Gateway & Bridge:** [MCPlex Gateway](https://infinitytechstack.uk/mcplex) · [PulseBridge IDE Companion](https://infinitytechstack.uk/pulsebridge) · [CostForge LLM FinOps](https://infinitytechstack.uk/api-calculator)
- **Free Companion Courses:** [AI Agents Academy](https://infinitytechstack.uk/agents-academy) · [MCP Academy](https://infinitytechstack.uk/mcp)
