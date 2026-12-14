# Contributing to AgentLens

Thank you for contributing to AgentLens.

## Development Setup

1. Clone the repository and install dependencies:

   ```bash
   npm install
   npm run dev
   ```

2. Open `http://localhost:3000` in your browser.

## Workspace Layout

- `src/app/` - Next.js App Router pages, API routes (`/api/ingest`, `/api/sessions`, `/api/search`, `/api/share`, `/api/storage`, `/api/stream`), and `/shared/[token]`.
- `src/lib/` - `types.ts` (pricing matrix and trace schema), `trace-store.ts` (JSON persistence and anomaly detection), `demo-data.ts`, and `api-auth.ts`.
- `src/mcp-server-entry.mts` - Stdio MCP server for IDE agents.
- `sdk/python/` - Zero-overhead Python SDK and framework adapters.
- `sdk/node/` - TypeScript/Node.js SDK (`agentlens-sdk`).
- `vscode-extension/` - VS Code debugger panel extension.
- `tests/` - Node native unit tests (`node --test tests/*.test.mjs`).

## Verification Before Opening a PR

Run all checks locally before submitting changes:

```bash
npm run lint
npm run build
npm test
cd sdk/node && npm run build
cd ../../vscode-extension && npm run compile
```

## Guidelines

- Keep changes focused and backwards compatible with existing trace ingest payloads.
- Do not commit API keys, `.data/` files, or `node_modules/`.
- Add unit tests in `tests/` for new pricing entries, security guards, or trace store behavior.
