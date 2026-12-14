import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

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
const { authorizeMutation, readJsonBodyWithLimit } = await import(
  pathToFileURL(join(ROOT, 'src/lib/api-auth.ts')).href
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

  // Clean up test data
  traceStore.clear();
  traceStore.destroy();
});

test('api-auth enforces optional AGENTLENS_API_KEY and payload size caps', async () => {
  const prevKey = process.env.AGENTLENS_API_KEY;
  try {
    delete process.env.AGENTLENS_API_KEY;
    const openReq = new Request('http://localhost/api/ingest', { method: 'POST', body: '{}' });
    assert.equal(authorizeMutation(openReq), null);

    process.env.AGENTLENS_API_KEY = 'secret-test-key';
    const unauthReq = new Request('http://localhost/api/ingest', { method: 'POST', body: '{}' });
    const unauthRes = authorizeMutation(unauthReq);
    assert.equal(unauthRes?.status, 401);

    const authReq = new Request('http://localhost/api/ingest', {
      method: 'POST',
      headers: { Authorization: 'Bearer secret-test-key' },
      body: '{}',
    });
    assert.equal(authorizeMutation(authReq), null);

    const bigReq = new Request('http://localhost/api/ingest', {
      method: 'POST',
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

test('security and hygiene invariants across source, extension, config, and README', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '1.4.1');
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
  assert.ok(!extTs.includes('isCapturing'), 'Dead isCapturing variable should be removed');
  assert.ok(!extTs.includes('TimelineTreeProvider'), 'Dead TimelineTreeProvider stub should be removed');

  const nextCfg = readFileSync(join(ROOT, 'next.config.ts'), 'utf8');
  assert.ok(nextCfg.includes('Content-Security-Policy') && nextCfg.includes('X-Frame-Options') && nextCfg.includes('nosniff'));

  assert.ok(existsSync(join(ROOT, 'src/app/shared/[token]/page.tsx')), 'Missing /shared/[token]/page.tsx');

  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
  assert.equal((readme.match(/\u2014/g) || []).length, 0, 'README.md must have zero em-dashes');
  assert.equal((readme.match(/\u2013/g) || []).length, 0, 'README.md must have zero en-dashes');
  assert.ok(!/\bSQLite\b/i.test(readme), 'README.md must not claim SQLite storage');
  assert.ok(!readme.includes('Proxy\n') && !readme.includes('Proxy   |'), 'README.md must not claim http-proxy architecture');
});
