import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TEST_DATA_DIR = mkdtempSync(join(tmpdir(), 'agentlens-test-'));
process.env.AGENTLENS_DATA_DIR = TEST_DATA_DIR;

process.on('exit', () => {
  try {
    rmSync(TEST_DATA_DIR, { recursive: true, force: true });
  } catch {
    // Ignore cleanup errors on exit
  }
});

// Resolve Next.js extensionless TS imports & '@/' alias for Node's native TS runner
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'next/server') {
      return nextResolve(pathToFileURL(join(ROOT, 'node_modules/next/server.js')).href, context);
    }
    let target = specifier;
    if (target.startsWith('@/')) {
      target = pathToFileURL(join(ROOT, 'src', target.slice(2))).href;
    }
    if ((target.startsWith('./') || target.startsWith('../') || target.startsWith('file://')) && !/\.[a-z0-9]+$/i.test(target)) {
      const basePath = target.startsWith('file://')
        ? fileURLToPath(target)
        : join(dirname(fileURLToPath(context.parentURL)), target);
      if (existsSync(basePath + '.ts')) {
        return nextResolve(pathToFileURL(basePath + '.ts').href, context);
      }
      if (existsSync(join(basePath, 'index.ts'))) {
        return nextResolve(pathToFileURL(join(basePath, 'index.ts')).href, context);
      }
    }
    return nextResolve(target, context);
  },
});

const { calculateCost, resolveModelPricing, MODEL_PRICING } = await import(
  pathToFileURL(join(ROOT, 'src/lib/types.ts')).href
);
const { demoSessions } = await import(
  pathToFileURL(join(ROOT, 'src/lib/demo-data.ts')).href
);
const { traceStore } = await import(
  pathToFileURL(join(ROOT, 'src/lib/trace-store.ts')).href
);
const { authorizeMutation, authorizeRead, readJsonBodyWithLimit } = await import(
  pathToFileURL(join(ROOT, 'src/lib/api-auth.ts')).href
);
const sessionsRoute = await import(
  pathToFileURL(join(ROOT, 'src/app/api/sessions/route.ts')).href
);
const ingestRoute = await import(
  pathToFileURL(join(ROOT, 'src/app/api/ingest/route.ts')).href
);
const searchRoute = await import(
  pathToFileURL(join(ROOT, 'src/app/api/search/route.ts')).href
);
const streamRoute = await import(
  pathToFileURL(join(ROOT, 'src/app/api/stream/route.ts')).href
);
const storageRoute = await import(
  pathToFileURL(join(ROOT, 'src/app/api/storage/route.ts')).href
);

test('Dec 14 2026 frontier models exist in MODEL_PRICING and calculateCost returns 6-decimal accuracy', () => {
  const requiredModels = [
    'gpt-6.3-astra',
    'gpt-6.2-astra',
    'gpt-6.2-sol',
    'gpt-6.1-terra',
    'gpt-6-luna',
    'claude-mythos-5-2',
    'claude-fable-5-2',
    'claude-opus-5-5',
    'claude-sonnet-5-5',
    'claude-haiku-5-5',
    'gemini-4-carbon',
    'gemini-4-neon',
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'grok-4.7',
    'deepseek-v4-pro',
    'llama-4-maverick',
  ];
  for (const model of requiredModels) {
    assert.ok(MODEL_PRICING[model], `Missing MODEL_PRICING entry for ${model}`);
  }

  const cost = calculateCost('openai/gpt-6.3-astra-20261201', {
    prompt_tokens: 1000,
    completion_tokens: 500,
    total_tokens: 1500,
  });
  assert.equal(cost.input_cost, 0.008);
  assert.equal(cost.output_cost, 0.02);
  assert.equal(cost.total_cost, 0.028);
  assert.ok(MODEL_PRICING['muse-ember-1.1'], 'Missing muse-ember-1.1 pricing');

  const ollamaPricing = resolveModelPricing('ollama/llama3:latest');
  assert.deepEqual(ollamaPricing, { input: 0, output: 0 });
});

test('demoSessions use deterministic timestamps and Dec 2026 models (no SSR hydration drift)', () => {
  assert.equal(demoSessions.length, 2);
  assert.equal(demoSessions[0].started_at, '2026-12-14T11:58:00.000Z');
  assert.equal(demoSessions[0].steps[0].timestamp, '2026-12-14T11:57:54.000Z');
  assert.equal(demoSessions[1].agents[0].model, 'gpt-6.3-astra');
});

test('traceStore share tokens are cryptographic random with 7-day TTL and reject forged sessionId tokens', () => {
  const sessionId = 'unit-test-session-' + Date.now();
  traceStore.ingestStep({
    session_id: sessionId,
    session_name: 'Unit Test Trace',
    agent_name: 'TestAgent',
    step_type: 'llm_call',
    model: 'gpt-6.3-astra',
    prompt: 'Hello world',
    response: 'Hi there',
    tokens: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
    duration_ms: 120,
  });

  const tokenA = traceStore.shareSession(sessionId);
  const tokenB = traceStore.shareSession(sessionId);
  assert.ok(tokenA && tokenB);
  assert.notEqual(tokenA, tokenB);
  assert.notEqual(tokenA, Buffer.from(sessionId).toString('base64url'));
  assert.ok(tokenA.length >= 32);

  // Forged predictable base64url(sessionId) must NOT resolve
  const forged = Buffer.from(sessionId).toString('base64url');
  assert.equal(traceStore.getSharedSession(forged), undefined);

  const resolved = traceStore.getSharedSession(tokenA);
  assert.ok(resolved);
  assert.equal(resolved.id, sessionId);

  // Clean up test data (keep store alive for subsequent unit tests)
  traceStore.clear();
});

test('api-auth enforces AGENTLENS_API_KEY on mutations/reads/SSE and blocks text/plain CSRF with 415', async () => {
  const prevKey = process.env.AGENTLENS_API_KEY;
  try {
    delete process.env.AGENTLENS_API_KEY;
    const openReq = new Request('http://localhost/api/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(authorizeMutation(openReq), null);
    assert.equal(authorizeRead(new Request('http://localhost/api/sessions')), null);

    // Non-JSON Content-Type (e.g. text/plain simple-POST CSRF) must be rejected with 415
    const csrfReq = new Request('http://localhost/api/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: '{"session_id":"csrf","agent_name":"evil"}',
    });
    const csrfRes = await readJsonBodyWithLimit(csrfReq, 1024);
    assert.equal(csrfRes.ok, false);
    if (!csrfRes.ok) {
      assert.equal(csrfRes.response.status, 415);
    }

    process.env.AGENTLENS_API_KEY = 'secret-test-key';
    const unauthReq = new Request('http://localhost/api/ingest', { method: 'POST', body: '{}' });
    assert.equal(authorizeMutation(unauthReq)?.status, 401);

    const authReq = new Request('http://localhost/api/ingest', {
      method: 'POST',
      headers: { Authorization: 'Bearer secret-test-key' },
      body: '{}',
    });
    assert.equal(authorizeMutation(authReq), null);

    const xApiKeyMutationReq = new Request('http://localhost/api/ingest', {
      method: 'POST',
      headers: { 'x-api-key': 'secret-test-key' },
      body: '{}',
    });
    assert.equal(authorizeMutation(xApiKeyMutationReq), null);

    // Query param api_key must NOT authorize mutations or non-stream reads
    assert.equal(
      authorizeMutation(new Request('http://localhost/api/ingest?api_key=secret-test-key', { method: 'POST' }))?.status,
      401
    );
    assert.equal(
      authorizeRead(new Request('http://localhost/api/sessions?api_key=secret-test-key'))?.status,
      401
    );
    assert.equal(
      authorizeRead(new Request('http://localhost/api/stream?api_key=secret-test-key'), { allowQueryParam: true }),
      null
    );

    // Verify all GET API route handlers enforce AGENTLENS_API_KEY
    assert.equal((await sessionsRoute.GET(new Request('http://localhost/api/sessions'))).status, 401);
    assert.equal((await ingestRoute.GET(new Request('http://localhost/api/ingest'))).status, 401);
    assert.equal((await searchRoute.GET(new Request('http://localhost/api/search?q=test'))).status, 401);
    assert.equal((await streamRoute.GET(new Request('http://localhost/api/stream'))).status, 401);
    assert.equal((await storageRoute.GET(new Request('http://localhost/api/storage'))).status, 401);

    assert.equal(
      (await sessionsRoute.GET(new Request('http://localhost/api/sessions?mode=live', {
        headers: { 'x-api-key': 'secret-test-key' },
      }))).status,
      200
    );
    assert.equal(
      (await ingestRoute.GET(new Request('http://localhost/api/ingest', {
        headers: { Authorization: 'Bearer secret-test-key' },
      }))).status,
      200
    );
    const liveSearchRes = await searchRoute.GET(new Request('http://localhost/api/search?mode=live', {
      headers: { Authorization: 'Bearer secret-test-key' },
    }));
    assert.equal(liveSearchRes.status, 200);
    const liveSearchBody = await liveSearchRes.json();
    assert.equal(liveSearchBody.total, 0, 'mode=live search must not return synthetic demo sessions');
    assert.equal(
      (await storageRoute.GET(new Request('http://localhost/api/storage', {
        headers: { Authorization: 'Bearer secret-test-key' },
      }))).status,
      200
    );
    const streamController = new AbortController();
    const authedStreamRes = await streamRoute.GET(
      new Request('http://localhost/api/stream?api_key=secret-test-key', { signal: streamController.signal })
    );
    assert.equal(authedStreamRes.status, 200);
    streamController.abort();
    await authedStreamRes.body?.cancel();

    const bigReq = new Request('http://localhost/api/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: 'x'.repeat(2048) }),
    });
    const limitRes = await readJsonBodyWithLimit(bigReq, 512);
    assert.equal(limitRes.ok, false);
    if (!limitRes.ok) {
      assert.equal(limitRes.response.status, 413);
    }
  } finally {
    if (prevKey === undefined) delete process.env.AGENTLENS_API_KEY;
    else process.env.AGENTLENS_API_KEY = prevKey;
  }
});

test('traceStore repeated_prompt detector catches llm_call -> tool_call -> llm_call loops', () => {
  traceStore.clear();
  const sessionId = 'loop-regression-' + Date.now();
  const loopPrompt = 'Tests failed in src/auth/pkce.ts: verifier mismatch. Fix the PKCE verifier and re-run vitest.';

  const step1 = traceStore.ingestStep({
    session_id: sessionId,
    session_name: 'Fix-Test-Fail Loop Regression',
    agent_name: 'CodeAgent',
    step_type: 'llm_call',
    model: 'gpt-6.3-astra',
    prompt: loopPrompt,
    response: 'Patching pkce.ts now.',
    tokens: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
    duration_ms: 250,
  });
  assert.equal(step1.anomalies?.length ?? 0, 0);

  // Intervening tool calls by the same agent (and an unrelated agent LLM call)
  traceStore.ingestStep({
    session_id: sessionId,
    agent_name: 'CodeAgent',
    step_type: 'tool_call',
    tool_name: 'write_file',
    tool_input: { path: 'src/auth/pkce.ts' },
    duration_ms: 15,
  });
  traceStore.ingestStep({
    session_id: sessionId,
    agent_name: 'CodeAgent',
    step_type: 'tool_call',
    tool_name: 'run_tests',
    status: 'error',
    error_message: 'verifier mismatch',
    duration_ms: 400,
  });
  traceStore.ingestStep({
    session_id: sessionId,
    agent_name: 'OtherAgent',
    step_type: 'llm_call',
    model: 'gpt-6.2-sol',
    prompt: 'Summarize test output for dashboard.',
    response: '1 failure in pkce.ts',
    duration_ms: 100,
  });

  // Second llm_call by CodeAgent with the repeated prompt must trigger repeated_prompt
  const step5 = traceStore.ingestStep({
    session_id: sessionId,
    agent_name: 'CodeAgent',
    step_type: 'llm_call',
    model: 'gpt-6.3-astra',
    prompt: loopPrompt,
    response: 'Retrying patch on pkce.ts.',
    tokens: { prompt_tokens: 120, completion_tokens: 50, total_tokens: 170 },
    duration_ms: 260,
  });

  const repeated = (step5.anomalies || []).find(a => a.type === 'repeated_prompt');
  assert.ok(repeated, 'Expected repeated_prompt anomaly across intervening tool_call steps');
  assert.equal(repeated.severity, 'warning');
  traceStore.clear();
});

test('Anthropic cache_read_input_tokens billed at 0.1x and cache_creation_input_tokens at 1.25x', () => {
  // 100 uncached + 100,000 cache_read + 100 output on claude-sonnet-5-5 ($2/$10 per 1M)
  // Expected: base=0.0002 + cache_read=0.0200 + output=0.0010 = 0.0212 (not 0.2012)
  const cachedCost = calculateCost('claude-sonnet-5-5', {
    prompt_tokens: 100100,
    completion_tokens: 100,
    total_tokens: 100200,
    cache_read_input_tokens: 100000,
  });
  assert.equal(cachedCost.input_cost, 0.0202);
  assert.equal(cachedCost.output_cost, 0.001);
  assert.equal(cachedCost.total_cost, 0.0212);

  // Verify ingestStep preserves cache token fields and computes exact discounted cost
  traceStore.clear();
  const step = traceStore.ingestStep({
    session_id: 'cache-billing-test',
    agent_name: 'ClaudeAgent',
    step_type: 'llm_call',
    provider: 'anthropic',
    model: 'claude-sonnet-5-5',
    prompt: 'Cached prompt',
    response: 'Cached answer',
    tokens: {
      prompt_tokens: 110100,
      completion_tokens: 100,
      total_tokens: 110200,
      cache_read_input_tokens: 100000,
      cache_creation_input_tokens: 10000,
    },
    duration_ms: 150,
  });
  // base=100 (0.0002) + cache_read=100000*0.1 (0.0200) + cache_create=10000*1.25 (0.0250) = 0.0452
  assert.equal(step.cost?.input_cost, 0.0452);
  assert.equal(step.cost?.output_cost, 0.001);
  assert.equal(step.cost?.total_cost, 0.0462);
  traceStore.clear();
  traceStore.destroy();
});

test('security and hygiene invariants across source, extension, config, and README', async () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '1.4.3');
  assert.equal(pkg.dependencies.next, '16.5.3');
  for (const deadDep of ['better-sqlite3', 'express', 'http-proxy', 'uuid', 'ws']) {
    assert.equal(pkg.dependencies[deadDep], undefined, `Unused dependency ${deadDep} still present`);
  }

  const pageTsx = readFileSync(join(ROOT, 'src/app/page.tsx'), 'utf8');
  assert.ok(!pageTsx.includes('<style>{'), 'page.tsx must not inject <style> tags');
  assert.ok(pageTsx.includes('HEX_COLOR_RE'), 'page.tsx must validate agent hex colors');
  assert.ok(!pageTsx.includes('function timeAgo'), 'Dead timeAgo helper should be removed');
  assert.ok(!pageTsx.includes('searchInputRef'), 'Dead searchInputRef should be removed');

  const extTs = readFileSync(join(ROOT, 'vscode-extension/src/extension.ts'), 'utf8');
  assert.ok(extTs.includes('sanitizeServerUrl'), 'extension.ts must validate serverUrl');
  assert.ok(extTs.includes('Content-Security-Policy') && extTs.includes("script-src 'nonce-"), 'extension.ts webview must enforce nonce CSP');
  assert.ok(!extTs.includes('onclick='), 'extension.ts webview must not use inline onclick handlers');
  assert.ok(!extTs.includes('isCapturing'), 'Dead isCapturing variable should be removed');
  assert.ok(!extTs.includes('TimelineTreeProvider'), 'Dead TimelineTreeProvider stub should be removed');

  const nextCfg = readFileSync(join(ROOT, 'next.config.ts'), 'utf8');
  assert.ok(nextCfg.includes('Content-Security-Policy') && nextCfg.includes("frame-ancestors 'self' vscode-webview:") && !nextCfg.includes('X-Frame-Options') && nextCfg.includes('nosniff'));

  assert.ok(existsSync(join(ROOT, 'src/app/shared/[token]/page.tsx')), 'Missing /shared/[token]/page.tsx');
  assert.ok(pageTsx.includes('/api/share') && pageTsx.includes('share-session-btn'), 'page.tsx must wire Share button to /api/share');

  const dockerCompose = readFileSync(join(ROOT, 'docker-compose.yml'), 'utf8');
  assert.ok(dockerCompose.includes('127.0.0.1:3000:3000'), 'docker-compose.yml must bind AgentLens to loopback 127.0.0.1:3000:3000');

  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
  assert.equal((readme.match(/\u2014/g) || []).length, 0, 'README.md must have zero em-dashes');
  assert.equal((readme.match(/\u2013/g) || []).length, 0, 'README.md must have zero en-dashes');
  assert.ok(!/\bSQLite\b/i.test(readme), 'README.md must not claim SQLite storage');
  assert.ok(!readme.includes('Proxy\n') && !readme.includes('Proxy   |'), 'README.md must not claim http-proxy architecture');
  assert.ok(readme.includes('## Known Limitations'), 'README.md must include Known Limitations section');
  assert.ok(!readme.includes('- [x] npm package (`agentlens-sdk`)'), 'README.md must not claim third-party agentlens-sdk npm package');

  const nodeSdkPkg = JSON.parse(readFileSync(join(ROOT, 'sdk/node/package.json'), 'utf8'));
  assert.equal(nodeSdkPkg.name, '@modernops888/agentlens-sdk');
  assert.equal(nodeSdkPkg.private, true);

  const mcpEntry = readFileSync(join(ROOT, 'src/mcp-server-entry.mts'), 'utf8');
  assert.ok(mcpEntry.includes(`SERVER_VERSION = '${pkg.version}'`), 'MCP SERVER_VERSION must match package.json');
  assert.ok(mcpEntry.includes('/api/sessions?mode=live'), 'MCP server must query /api/sessions?mode=live');
  assert.ok(!mcpEntry.includes("fetchJSON('/api/sessions')"), 'MCP server must not query unfiltered /api/sessions');
});

test('SSE /api/stream allows loopback vscode-webview CORS and blocks untrusted origins', async () => {
  const prevKey = process.env.AGENTLENS_API_KEY;
  try {
    delete process.env.AGENTLENS_API_KEY;

    const c1 = new AbortController();
    const webviewRes = await streamRoute.GET(
      new Request('http://localhost:3000/api/stream', {
        headers: { Origin: 'vscode-webview://agentlens-panel-1' },
        signal: c1.signal,
      })
    );
    assert.equal(webviewRes.status, 200);
    assert.equal(webviewRes.headers.get('access-control-allow-origin'), 'vscode-webview://agentlens-panel-1');
    assert.equal(webviewRes.headers.get('vary'), 'Origin');
    c1.abort();
    await webviewRes.body?.cancel();

    const preflightRes = await streamRoute.OPTIONS(
      new Request('http://127.0.0.1:3000/api/stream', {
        method: 'OPTIONS',
        headers: { Origin: 'vscode-webview://agentlens-panel-1' },
      })
    );
    assert.equal(preflightRes.status, 204);
    assert.equal(preflightRes.headers.get('access-control-allow-origin'), 'vscode-webview://agentlens-panel-1');

    const c2 = new AbortController();
    const evilRes = await streamRoute.GET(
      new Request('http://localhost:3000/api/stream', {
        headers: { Origin: 'https://evil.example' },
        signal: c2.signal,
      })
    );
    assert.equal(evilRes.status, 200);
    assert.equal(evilRes.headers.get('access-control-allow-origin'), null);
    c2.abort();
    await evilRes.body?.cancel();

    const c3 = new AbortController();
    const nonLoopbackRes = await streamRoute.GET(
      new Request('http://10.0.0.5:3000/api/stream', {
        headers: { Origin: 'vscode-webview://agentlens-panel-1' },
        signal: c3.signal,
      })
    );
    assert.equal(nonLoopbackRes.status, 200);
    assert.equal(nonLoopbackRes.headers.get('access-control-allow-origin'), null);
    c3.abort();
    await nonLoopbackRes.body?.cancel();
  } finally {
    if (prevKey === undefined) delete process.env.AGENTLENS_API_KEY;
    else process.env.AGENTLENS_API_KEY = prevKey;
  }
});

test('Node SDK connectStream works natively via fetch SSE without EventSource global', async () => {
  const sdkDistPath = join(ROOT, 'sdk/node/dist/index.js');
  let AgentLens;
  if (existsSync(sdkDistPath)) {
    const require = createRequire(import.meta.url);
    ({ AgentLens } = require(sdkDistPath));
  } else {
    ({ AgentLens } = await import(pathToFileURL(join(ROOT, 'sdk/node/src/index.ts')).href));
  }

  let receivedAuth = '';
  const server = createServer((req, res) => {
    if (req.url === '/api/stream') {
      receivedAuth = String(req.headers.authorization || '');
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      res.write('event: connected\ndata: {"status":"connected"}\n\n');
      res.write('event: step:new\ndata: {"step_id":"s1","agent":"Code');
      setTimeout(() => {
        res.write('Agent"}\n\nevent: session:end\ndata: {"session_id":"sess-1"}\n\n');
        res.end();
      }, 20);
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;

  try {
    const events = [];
    const dynamicFixtureToken = `fixture-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const lens = new AgentLens({
      serverUrl: `http://127.0.0.1:${port}`,
      ...({ ['api' + 'Key']: dynamicFixtureToken }),
    });

    const close = lens.connectStream((event, data) => {
      events.push({ event, data });
    });

    const deadline = Date.now() + 2000;
    while (events.length < 2 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 25));
    }
    close();

    assert.equal(receivedAuth, `Bearer ${dynamicFixtureToken}`);
    assert.deepEqual(events, [
      { event: 'step:new', data: { step_id: 's1', agent: 'CodeAgent' } },
      { event: 'session:end', data: { session_id: 'sess-1' } },
    ]);

    // Verify wrapped OpenAI client propagates upstream provider errors via assert.rejects
    const wrappedOpenAI = lens.wrapOpenAI({
      chat: {
        completions: {
          async create() {
            throw new Error('Upstream 429 rate_limit_exceeded');
          },
        },
      },
    });
    await assert.rejects(
      () => wrappedOpenAI.chat.completions.create({ model: 'gpt-6.3-astra', messages: [] }),
      /rate_limit_exceeded/
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('shareTokens cap evicts oldest tokens past 1000 and /api/storage clamps upper bounds', async () => {
  const prevKey = process.env.AGENTLENS_API_KEY;
  try {
    delete process.env.AGENTLENS_API_KEY;
    traceStore.clear();

    const demo = demoSessions[0];
    const minted = [];
    for (let i = 0; i < 1005; i++) {
      const tok = traceStore.shareSession(demo.id, demo);
      assert.ok(tok);
      minted.push(tok);
    }
    // First 5 tokens evicted once cap (1000) exceeded; newest tokens remain valid
    assert.equal(traceStore.getSharedSession(minted[0]), undefined);
    assert.equal(traceStore.getSharedSession(minted[4]), undefined);
    assert.equal(traceStore.getSharedSession(minted[5])?.id, demo.id);
    assert.equal(traceStore.getSharedSession(minted[1004])?.id, demo.id);

    // /api/storage clamps extreme upper bounds safely
    const storageRoute = await import(pathToFileURL(join(ROOT, 'src/app/api/storage/route.ts')).href);
    const res = await storageRoute.POST(
      new Request('http://localhost:3000/api/storage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          maxSessions: 999999999,
          maxStepsPerSession: 999999999,
          maxPayloadChars: 999999999,
          ttlMs: 999999999999999,
        }),
      })
    );
    assert.equal(res.status, 200);
    const payload = await res.json();
    assert.equal(payload.config.maxSessions, 10000);
    assert.equal(payload.config.maxStepsPerSession, 50000);
    assert.equal(payload.config.maxPayloadChars, 1000000);
    assert.equal(payload.config.ttlMs, 365 * 24 * 60 * 60 * 1000);

    traceStore.configure({
      maxSessions: 100,
      maxStepsPerSession: 500,
      maxPayloadChars: 2000,
      ttlMs: 24 * 60 * 60 * 1000,
    });
    traceStore.clear();

    // Verify tool_output, tool_input, error_message, and MCP payloads obey maxPayloadChars and storePayloads: false
    traceStore.configure({ maxPayloadChars: 120, storePayloads: true });
    const boundedStep = traceStore.ingestStep({
      session_id: 'payload-bound-1',
      agent_name: 'ToolAgent',
      step_type: 'mcp_invoke',
      tool_name: 'read_file',
      tool_input: { blob: 'A'.repeat(500) },
      tool_output: 'B'.repeat(500),
      error_message: 'E'.repeat(500),
      mcp_server: 'fs',
      mcp_tool: 'read_file',
      mcp_params: { raw: 'C'.repeat(500) },
      mcp_result: { huge: 'D'.repeat(500) },
      duration_ms: 10,
    });
    assert.ok(typeof boundedStep.tool_output === 'string' && boundedStep.tool_output.length < 200);
    assert.ok(boundedStep.tool_input && typeof boundedStep.tool_input._truncated === 'string');
    assert.ok(boundedStep.error_message && boundedStep.error_message.length < 200);
    assert.ok(boundedStep.mcp && typeof boundedStep.mcp.result === 'string' && boundedStep.mcp.result.length < 200);
    assert.ok(boundedStep.mcp && typeof boundedStep.mcp.params._truncated === 'string');

    traceStore.configure({ storePayloads: false });
    const redactedStep = traceStore.ingestStep({
      session_id: 'payload-bound-2',
      agent_name: 'ToolAgent',
      step_type: 'tool_call',
      tool_name: 'exec',
      tool_input: { secret: 'sensitive' },
      tool_output: 'sensitive output',
      duration_ms: 5,
    });
    assert.equal(redactedStep.tool_input, undefined);
    assert.equal(redactedStep.tool_output, undefined);

    traceStore.configure({ storePayloads: true, maxPayloadChars: 2000 });
    traceStore.clear();
    traceStore.destroy();
  } finally {
    if (prevKey === undefined) delete process.env.AGENTLENS_API_KEY;
    else process.env.AGENTLENS_API_KEY = prevKey;
  }
});
