import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  GeminiProviderAdapter,
  isSupportedGeminiModel,
  validateAIResponseContent,
} from '../packages/ai-core/dist/index.js';
import {
  TEST_ADMIN_EMAIL,
  TEST_ADMIN_PASSWORD,
  loginTestAdmin,
} from './helpers/admin-auth.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const serverEntry = path.join(rootDir, 'apps', 'server', 'dist', 'index.js');

async function waitForServer(baseUrl, timeoutMs = 10_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Server at ${baseUrl} did not respond within ${timeoutMs}ms`);
}

function startValidationMockGeminiServer() {
  let failNextStream = true;
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const userText = body.contents?.[body.contents.length - 1]?.parts?.[0]?.text ?? '';

    if (req.url?.includes(':streamGenerateContent')) {
      if (failNextStream) {
        failNextStream = false;
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Transient stream hiccup' } }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write(
        `data: ${JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Verified ' }] } }],
        })}\n\n`
      );
      res.write(
        `data: ${JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Gemini stream reply.' }] }, finishReason: 'STOP' }],
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 6, totalTokenCount: 16 },
        })}\n\n`
      );
      res.end();
      return;
    }

    if (req.url?.includes(':generateContent')) {
      if (userText.includes('TRIGGER_SAFETY_BLOCK')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            candidates: [{ finishReason: 'SAFETY', content: { parts: [] } }],
          })
        );
        return;
      }

      const replyText = userText.includes('Health check')
        ? 'OK'
        : userText.includes('TRIGGER_KEY_ECHO')
          ? 'Accidentally AQ.Ab8RN6MockSecretKey12345678901234567890'
          : 'Grounded reply from Phase 09 Gemini integration.';

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          candidates: [{ finishReason: 'STOP', content: { parts: [{ text: replyText }] } }],
          usageMetadata: { promptTokenCount: 25, candidatesTokenCount: 12, totalTokenCount: 37 },
        })
      );
      return;
    }

    res.writeHead(404).end();
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}/v1beta` });
    });
  });
}

async function main() {
  console.log('1) Testing Phase 09 response validator & model validator...');
  assert.equal(isSupportedGeminiModel('gemini-3.5-flash-lite'), true);
  assert.equal(isSupportedGeminiModel('gemini-2.5-flash'), true);
  assert.equal(isSupportedGeminiModel(''), false);

  const emptyVal = validateAIResponseContent('   \u0000  ');
  assert.equal(emptyVal.valid, false);
  assert.ok(emptyVal.issues.includes('empty_response'));

  const keyLeakVal = validateAIResponseContent(
    'Key AQ.Ab8RN6TestSecret12345678901234567890 and AIzaSyDummySecretKey12345678901234567890'
  );
  assert.equal(keyLeakVal.redacted, true);
  assert.ok(!keyLeakVal.content.includes('AQ.Ab8RN6'));
  assert.ok(!keyLeakVal.content.includes('AIzaSy'));

  const mock = await startValidationMockGeminiServer();
  const adapter = new GeminiProviderAdapter({
    apiKey: 'AQ.Ab8MockGeminiKey12345678901234567890',
    baseUrl: mock.baseUrl,
    defaultModel: 'gemini-3.5-flash-lite',
    defaultMaxRetries: 0,
  });

  console.log('2) Testing Gemini SAFETY block finishReason error handling...');
  await assert.rejects(
    () =>
      adapter.generateText({
        messages: [{ role: 'user', content: 'TRIGGER_SAFETY_BLOCK' }],
      }),
    (err) => err.code === 'GEMINI_SAFETY_BLOCKED' && err.statusCode === 422
  );

  const port = 5073;
  const serverUrl = `http://127.0.0.1:${port}`;
  const proc = spawn('node', [serverEntry], {
    cwd: rootDir,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      ADMIN_EMAIL: TEST_ADMIN_EMAIL,
      ADMIN_PASSWORD: TEST_ADMIN_PASSWORD,
      AI_PROVIDER: 'gemini',
      AI_MODEL: 'gemini-3.5-flash-lite',
      GEMINI_API_KEY: 'AQ.Ab8MockServerKey12345678901234567890',
      GEMINI_BASE_URL: mock.baseUrl,
      EMBEDDING_PROVIDER: 'local',
      SUPABASE_URL: '',
      SUPABASE_ANON_KEY: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await waitForServer(serverUrl);
    console.log('3) Testing /api/chat/validate & rate limit headers...');
    const valRes = await fetch(`${serverUrl}/api/chat/validate`);
    assert.equal(valRes.status, 200);
    assert.ok(valRes.headers.get('ratelimit-limit'), 'Expected RateLimit headers on /api');
    const valData = await valRes.json();
    assert.equal(valData.configured, true);
    assert.equal(valData.activeModel, 'gemini-3.5-flash-lite');
    assert.equal(valData.modelSupported, true);
    assert.ok(!JSON.stringify(valData).includes('AQ.Ab8MockServerKey'));

    console.log('4) Testing /api/chat/stream automatic fallback & redaction...');
    const streamRes = await fetch(`${serverUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Tell me about Campus Lost and Found project',
        mode: 'professional',
        language: 'en',
      }),
    });
    assert.equal(streamRes.status, 200);
    const sseText = await streamRes.text();
    assert.ok(sseText.includes('event: done'), 'Expected stream fallback to finish with done event');
    assert.ok(!sseText.includes('AQ.Ab8MockServerKey'));

    console.log('5) Testing authenticated POST /api/admin/ai/validate...');
    const { headers } = await loginTestAdmin(serverUrl);
    const adminValRes = await fetch(`${serverUrl}/api/admin/ai/validate`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ probeLive: true }),
    });
    assert.equal(adminValRes.status, 200);
    const adminVal = await adminValRes.json();
    assert.equal(adminVal.liveCheck?.ok, true);

    console.log('ALL PHASE 09 GEMINI INTEGRATION & VALIDATION TESTS PASSED.');
  } finally {
    proc.kill('SIGTERM');
    mock.server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
