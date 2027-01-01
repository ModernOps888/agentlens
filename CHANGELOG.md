# Changelog

All notable changes to AgentLens are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.4.3] - 2027-01-01

### Security
- **Dependency Advisory Remediation (`package-lock.json`)**: Resolved transitive `minimatch` and `@isaacs/nonrecursive-glob-match` DoS/memory-retention advisories (`GHSA-p9q2-3w37-w9wr`, `GHSA-69rp-mmxg-f33g`, `GHSA-x3pc-7mcg-p4r2`; `0` `npm audit` vulnerabilities across root, `sdk/node`, and `vscode-extension`).
- **VS Code Webview Nonce Content-Security-Policy (`vscode-extension/src/extension.ts`)**: Enforced a strict per-panel cryptographic `nonce` CSP (`default-src 'none'`, locked `frame-src`/`connect-src`) and replaced inline event handlers with `addEventListener`.
- **Tool, Error & MCP Payload Storage Bounding (`src/lib/trace-store.ts`)**: Applied `storePayloads` redaction and `maxPayloadChars` truncation to `tool_input`, `tool_output`, `decision_reason`, `error_message`, `mcp.params`, and `mcp.result`, and capped `agentColorMap` at `1,000` entries to prevent unbounded `.data/sessions.json` growth.

### Changed
- **2027 Model Horizon & Clean ASCII Punctuation**: Marked `gemini-4-argon` as retired post-Dec 15, 2026 in `MODEL_PRICING` notes and standardized clean ASCII punctuation across source, UI placeholders, and Python/Node SDK comments.

## [1.4.2] - 2026-12-21

### Security
- **Next.js December 2026 Security Patch (`16.5.3`)**: Upgraded `next` and `eslint-config-next` from `16.5.1` to `16.5.3` (`npm audit`: `0` vulnerabilities across root, `sdk/node`, and `vscode-extension`), incorporating all fixes from the December 2026 Next.js security release.
- **Python SDK OSV Dependency Floor Remediation (`sdk/python/pyproject.toml`)**: Raised minimum dependency versions to OSV-clean floors (`requests>=2.34.2,<3.0.0` and `aiohttp>=3.14.5,<4.0.0`).
- **Read/SSE API Key Enforcement, JSON CSRF Guard & Bounded Share/Storage Limits**: Enforced `AGENTLENS_API_KEY` across read and SSE routes (`authorizeRead`), rejected non-JSON POST `Content-Type` headers with `415`, capped `TraceStore` share tokens at `1,000` with expired-first and FIFO eviction, wrote `.data/sessions.json` with `0700`/`0600` permissions, and clamped upper ceilings on `POST /api/storage`.
- **VS Code Webview CSP/CORS & Semver Remediation**: Enabled `frame-ancestors 'self' vscode-webview:` CSP and loopback-only `vscode-webview://` CORS on `/api/stream`, sanitized extension `serverUrl`, and resolved the transitive `semver` advisory.
- **Private Vulnerability Reporting & `SECURITY.md`**: Enabled GitHub Private Vulnerability Reporting and added `SECURITY.md`.

### Fixed
- **SDKs, MCP Server & UI Share Wiring**: Packaged `sdk/python/agentlens` with adapter submodules, switched Node SDK `connectStream()` to native `fetch` SSE with Bearer header support, wired the dashboard Share button to `POST /api/share`, fixed Anthropic prompt-cache token billing (`0.1x` read / `1.25x` write), improved `repeated_prompt` loop detection across interleaved tool calls, and scoped MCP queries to `?mode=live`.

## [1.4.1] - 2026-12-14

### Fixed
- **December 2026 Vendor Pricing & SDK Alignment**: Aligned `MODEL_PRICING` across OpenAI, Anthropic, Google Gemini, DeepSeek, xAI Grok, Mistral, Kimi, and Qwen4, replaced `muse-spark-1.3` with `muse-ember-1.1`, and calibrated demo session step costs.

## [1.4.0] - 2026-12-14

### Security
- **Dependency Cleanup & Core Hardening**: Removed unused dependencies (`better-sqlite3`, `express`, `http-proxy`, `uuid`, `ws`), upgraded React to `19.3.1`, added CSP and `nosniff` headers, validated UI hex colors, and replaced predictable share tokens with cryptographic 7-day TTL tokens.

### Changed
- **December 2026 Frontier Model Horizon**: Updated `MODEL_PRICING`, Python and Node SDKs, deterministic demo sessions, and CI test suite.

[1.4.3]: https://github.com/ModernOps888/agentlens/compare/v1.4.2...v1.4.3
[1.4.2]: https://github.com/ModernOps888/agentlens/compare/v1.4.1...v1.4.2
[1.4.1]: https://github.com/ModernOps888/agentlens/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/ModernOps888/agentlens/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/ModernOps888/agentlens/releases/tag/v1.3.0
