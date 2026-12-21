# Security Policy

## Supported Versions

Only the latest release branch receives security updates. Users running `v1.4.1` or earlier should upgrade to `v1.4.2` or newer.

| Version | Supported |
| ------- | --------- |
| 1.4.2+  | Yes       |
| <= 1.4.1 | No       |

## Reporting a Vulnerability

Please do **not** report undisclosed security vulnerabilities in public GitHub issues, discussions, or pull requests.

Use **GitHub Private Vulnerability Reporting** on this repository:

1. Navigate to [https://github.com/ModernOps888/agentlens/security/advisories/new](https://github.com/ModernOps888/agentlens/security/advisories/new) (or open the **Security** tab and click **Report a vulnerability**).
2. Include the affected AgentLens version or commit hash, deployment configuration (with `AGENTLENS_API_KEY` redacted), reproduction steps or regression tests, and impact assessment.

We review private advisory submissions promptly, coordinate fixes and regression tests inside the private GitHub Security Advisory workspace, and credit reporters upon publication unless anonymity is requested.

## Security Boundary Scope

AgentLens enforces the following server, dashboard, SDK, and extension controls:

- Optional constant-time SHA-256 `timingSafeEqual` Bearer / `x-api-key` authentication (`AGENTLENS_API_KEY`) across read, mutation, and SSE endpoints (`authorizeMutation`, `authorizeRead`)
- Cross-origin `text/plain` and form-POST CSRF blocking (`415 Unsupported Media Type` when `Content-Type` does not include `application/json`) and strict payload byte-size caps (`413`)
- Cryptographic 192-bit random share tokens (`randomBytes(24)`) with 7-day TTL, bounded capacity (`MAX_SHARE_TOKENS = 1000`), and owner-restricted `.data/sessions.json` permissions (`0700`/`0600` on POSIX)
- Upper-bounded storage limits (`ttlMs`, `maxSessions`, `maxStepsPerSession`, `maxPayloadChars`) on `POST /api/storage`
- Strict `Content-Security-Policy` (`frame-ancestors 'self' vscode-webview:`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, validated agent hex colors in the UI, loopback-only `vscode-webview://` SSE CORS, and loopback-only Docker port binding (`127.0.0.1:3000:3000`)
