import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const serverEntry = path.join(rootDir, 'apps', 'server', 'dist', 'index.js');
const widgetBundle = path.join(rootDir, 'apps', 'widget', 'dist', 'jd-ai-widget.js');

async function waitForServer(baseUrl, timeoutMs = 10_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch {
      // wait
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Server at ${baseUrl} did not respond within ${timeoutMs}ms`);
}

function startMockLLM() {
  const server = http.createServer(async (req, res) => {
    if (req.url === '/v1/chat/completions' && req.method === 'POST') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const sys = body.messages?.find((m) => m.role === 'system')?.content ?? '';
      const isThanglish = sys.includes('LANGUAGE DIRECTIVE (Thanglish');
      const reply = isThanglish
        ? 'Dhinesh Campus Lost and Found 2.0 project React & Node.js use panni build pannirukaaru.'
        : 'Dhinesh Jayavel developed Campus Lost and Found 2.0 using React, TypeScript, and Node.js.';
      if (body.stream) {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        res.write(
          `data: ${JSON.stringify({
            model: 'mock-widget-llm',
            choices: [{ delta: { content: reply } }],
          })}\n\n`
        );
        res.write('data: [DONE]\n\n');
        res.end();
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          model: 'mock-widget-llm',
          choices: [{ message: { content: reply } }],
          usage: { prompt_tokens: 120, completion_tokens: 24, total_tokens: 144 },
        })
      );
      return;
    }
    res.writeHead(404).end();
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}/v1` });
    });
  });
}

async function main() {
  const bundleCode = await fs.readFile(widgetBundle, 'utf8');
  assert.ok(bundleCode.length > 1000, 'Compiled jd-ai-widget.js bundle must exist');
  assert.ok(!bundleCode.includes('SERVICE_ROLE_KEY'), 'Widget script must contain zero secrets');
  assert.ok(!bundleCode.includes('GEMINI_API_KEY'), 'Widget script must contain zero secrets');

  const mockAi = await startMockLLM();
  const port = 5070;
  const baseUrl = `http://127.0.0.1:${port}`;

  const proc = spawn('node', [serverEntry], {
    cwd: rootDir,
    env: {
      ...process.env,
      PORT: String(port),
      AI_PROVIDER: 'openai',
      OPENAI_API_KEY: 'sk-widget-secret-must-not-leak',
      OPENAI_BASE_URL: mockAi.baseUrl,
      WIDGET_ALLOWED_ORIGINS:
        'http://127.0.0.1:5175,http://127.0.0.1:5176,http://127.0.0.1:5177',
      WIDGET_PUBLIC_KEYS: 'jd-portfolio-public,jayavel-events-public,jd-sample-public',
      WIDGET_RATE_LIMIT_MAX: '8',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await waitForServer(baseUrl);

    console.log('1) Verifying cross-origin jd-ai-widget.js bundle serving...');
    const jsRes = await fetch(`${baseUrl}/jd-ai-widget.js`, {
      headers: { Origin: 'http://127.0.0.1:5176' },
    });
    if (jsRes.status !== 200) {
      console.error('Unexpected /jd-ai-widget.js response:', jsRes.status, await jsRes.text());
    }
    assert.equal(jsRes.status, 200);
    assert.equal(jsRes.headers.get('cross-origin-resource-policy'), 'cross-origin');

    console.log('2) Verifying unauthorized origin & invalid widget key blocking...');
    const badOriginRes = await fetch(`${baseUrl}/api/widget/config?widgetKey=jd-portfolio-public`, {
      headers: {
        Origin: 'https://unauthorized-site.example',
        'X-JD-Widget-Key': 'jd-portfolio-public',
      },
    });
    assert.equal(badOriginRes.status, 403);

    const badKeyRes = await fetch(`${baseUrl}/api/widget/config`, {
      headers: {
        Origin: 'http://127.0.0.1:5176',
        'X-JD-Widget-Key': 'invalid-public-key',
      },
    });
    assert.equal(badKeyRes.status, 403);
    assert.equal((await badKeyRes.json()).error.code, 'WIDGET_INVALID_PUBLIC_KEY');

    console.log('3) Verifying allowed portfolio & catering origins...');
    const portCfg = await fetch(`${baseUrl}/api/widget/config`, {
      headers: {
        Origin: 'http://127.0.0.1:5176',
        'X-JD-Widget-Key': 'jd-portfolio-public',
      },
    });
    assert.equal(portCfg.status, 200);
    const portCfgText = await portCfg.text();
    assert.ok(!portCfgText.includes('sk-widget-secret-must-not-leak'));
    const portCfgJson = JSON.parse(portCfgText);
    assert.equal(portCfgJson.originVerified, true);
    assert.ok(portCfgJson.supportedLanguages.some((l) => l.id === 'ta'));
    assert.ok(portCfgJson.supportedLanguages.some((l) => l.id === 'thanglish'));

    const cateringCfg = await fetch(`${baseUrl}/api/widget/config`, {
      headers: {
        Origin: 'http://127.0.0.1:5177',
        'X-JD-Widget-Key': 'jayavel-events-public',
      },
    });
    assert.equal(cateringCfg.status, 200);

    console.log('4) Verifying widget multilingual chat, conversation context & SSE streaming...');
    const chatRes = await fetch(`${baseUrl}/api/widget/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://127.0.0.1:5176',
        'X-JD-Widget-Key': 'jd-portfolio-public',
      },
      body: JSON.stringify({
        message: 'Dhinesh enna projects pannirukaaru?',
        sessionId: 'widget-test-session',
        mode: 'auto',
        language: 'auto',
      }),
    });
    assert.equal(chatRes.status, 200);
    const chatBody = await chatRes.json();
    assert.equal(chatBody.message.detectedLanguage, 'thanglish');
    assert.ok(chatBody.conversation.id);

    const streamRes = await fetch(`${baseUrl}/api/widget/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://127.0.0.1:5177',
        'X-JD-Widget-Key': 'jayavel-events-public',
      },
      body: JSON.stringify({
        message: 'Which technologies did he use?',
        conversationId: chatBody.conversation.id,
        sessionId: 'widget-test-session',
        mode: 'professional',
        language: 'en',
      }),
    });
    assert.equal(streamRes.status, 200);
    const sseText = await streamRes.text();
    assert.ok(sseText.includes('event: done'));

    console.log('5) Verifying widget rate limit enforcement (429)...');
    let hitRateLimit = false;
    for (let i = 0; i < 12; i += 1) {
      const r = await fetch(`${baseUrl}/api/widget/config`, {
        headers: {
          Origin: 'http://127.0.0.1:5175',
          'X-JD-Widget-Key': 'jd-sample-public',
        },
      });
      if (r.status === 429) {
        hitRateLimit = true;
        break;
      }
    }
    assert.equal(hitRateLimit, true, 'Widget limiter must trigger 429 when max is exceeded');

    console.log('PASS: All Phase 8 Widget security, CORS/origin, streaming & multilingual tests passed.');
  } finally {
    proc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 300));
    mockAi.server.close();
  }
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
