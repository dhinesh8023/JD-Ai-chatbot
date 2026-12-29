import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TEST_ADMIN_EMAIL,
  TEST_ADMIN_PASSWORD,
  loginTestAdmin,
} from './helpers/admin-auth.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const serverEntry = path.join(rootDir, 'apps', 'server', 'dist', 'index.js');

const SERVER_PORT = 5064;
const BASE_URL = `http://127.0.0.1:${SERVER_PORT}`;

async function waitForServer(timeoutMs = 10_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {
      // wait
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Server did not respond within ${timeoutMs}ms`);
}

function startMultilingualMockLLM() {
  const capturedPrompts = [];
  const server = http.createServer(async (req, res) => {
    if (req.url !== '/v1/chat/completions' || req.method !== 'POST') {
      res.writeHead(404).end();
      return;
    }

    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const sysPrompt = body.messages?.find((m) => m.role === 'system')?.content ?? '';
    capturedPrompts.push(sysPrompt);

    let reply = 'Dhinesh Jayavel built Campus Lost and Found 2.0 using React, TypeScript, and Node.js.';
    if (sysPrompt.includes('LANGUAGE DIRECTIVE (Tamil')) {
      reply = 'தினேஷ் ஜெயவேல் React, TypeScript மற்றும் Node.js பயன்படுத்தி Campus Lost and Found 2.0 திட்டத்தை உருவாக்கியுள்ளார்.';
    } else if (sysPrompt.includes('LANGUAGE DIRECTIVE (Thanglish')) {
      reply = 'Dhinesh Jayavel React, TypeScript, Node.js use panni Campus Lost and Found 2.0 project build pannirukaaru.';
    } else if (sysPrompt.includes('LANGUAGE DIRECTIVE (Hindi')) {
      reply = 'Dhinesh Jayavel ne React, TypeScript aur Node.js ke saath Campus Lost and Found 2.0 project banaya hai.';
    }

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        model: 'mock-multilingual-llm',
        choices: [{ message: { content: reply } }],
        usage: { prompt_tokens: 160, completion_tokens: 35, total_tokens: 195 },
      })
    );
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        port: typeof addr === 'object' && addr ? addr.port : 0,
        capturedPrompts,
      });
    });
  });
}

async function run() {
  const mock = await startMultilingualMockLLM();

  const child = spawn(process.execPath, [serverEntry], {
    cwd: rootDir,
    env: {
      ...process.env,
      PORT: String(SERVER_PORT),
      NODE_ENV: 'test',
      ADMIN_EMAIL: TEST_ADMIN_EMAIL,
      ADMIN_PASSWORD: TEST_ADMIN_PASSWORD,
      AI_PROVIDER: 'openai',
      AI_MODEL: 'gpt-4o-mini',
      OPENAI_API_KEY: 'test-multilingual-key',
      OPENAI_BASE_URL: `http://127.0.0.1:${mock.port}/v1`,
      EXTRA_LANGUAGES: 'te:Telugu,ml:Malayalam,kn:Kannada',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const createdItemIds = [];
  const createdConvIds = [];
  let adminHeaders = {};

  try {
    await waitForServer();
    ({ headers: adminHeaders } = await loginTestAdmin(BASE_URL));

    // 1. Verify configurable languages endpoint
    const langsRes = await fetch(`${BASE_URL}/api/chat/languages`);
    assert.equal(langsRes.status, 200);
    const langsData = await langsRes.json();
    const langIds = langsData.languages.map((l) => l.id);
    for (const expected of ['auto', 'en', 'ta', 'thanglish', 'hi', 'te', 'ml', 'kn']) {
      assert.ok(langIds.includes(expected), `Language "${expected}" must be configured`);
    }

    // Seed verified Campus Lost and Found project
    const seedRes = await fetch(`${BASE_URL}/api/admin/knowledge/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...adminHeaders },
      body: JSON.stringify({
        title: 'Campus Lost and Found 2.0',
        category: 'projects',
        content:
          'Completed in 2026: Campus Lost and Found 2.0 was built by Dhinesh Jayavel using React, TypeScript, Node.js, Express, and Supabase PostgreSQL.',
        verificationStatus: 'verified',
        isPublic: true,
      }),
    });
    assert.equal(seedRes.status, 201);
    const seeded = await seedRes.json();
    createdItemIds.push(seeded.item.id);

    // 2. Test identical question in English, Tamil, and Thanglish -> factual consistency
    const enRes = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: "Tell me about Dhinesh's projects." }),
    });
    const enData = await enRes.json();
    createdConvIds.push(enData.conversationId);
    assert.equal(enData.detectedLanguage, 'en');
    assert.ok(enData.sources.some((s) => s.title.includes('Campus Lost and Found')));

    const taRes = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'தினேஷ் செய்த projects பற்றி சொல்லுங்கள்.' }),
    });
    const taData = await taRes.json();
    createdConvIds.push(taData.conversationId);
    assert.equal(taData.detectedLanguage, 'ta');
    assert.equal(taData.ragDiagnostics.isMixedLanguage, true);
    assert.ok(taData.sources.some((s) => s.title.includes('Campus Lost and Found')));
    assert.ok(taData.message.content.includes('React') && taData.message.content.includes('Campus Lost and Found 2.0'));

    const thanglishRes = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Dhinesh oda projects pathi sollu.' }),
    });
    const thanglishData = await thanglishRes.json();
    createdConvIds.push(thanglishData.conversationId);
    assert.equal(thanglishData.detectedLanguage, 'thanglish');
    assert.equal(thanglishData.ragDiagnostics.isMixedLanguage, true);
    assert.ok(thanglishData.sources.some((s) => s.title.includes('Campus Lost and Found')));
    assert.ok(thanglishData.message.content.includes('React') && thanglishData.message.content.includes('Campus Lost and Found 2.0'));

    // 3. Verify Hindi & Configurable Extra Language (Telugu)
    const hiRes = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Dhinesh ke projects ke baare mein batao.' }),
    });
    const hiData = await hiRes.json();
    createdConvIds.push(hiData.conversationId);
    assert.equal(hiData.detectedLanguage, 'hi');
    assert.ok(hiData.sources.some((s) => s.title.includes('Campus Lost and Found')));

    const teEvalRes = await fetch(`${BASE_URL}/api/chat/evaluate-rag`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'దినేష్ ప్రాజెక్ట్స్ గురించి చెప్పండి' }),
    });
    const teEval = await teEvalRes.json();
    assert.equal(teEval.detectedLanguage, 'te');

    // 4. Follow-up language preservation ("explain more" after Tamil turn keeps Tamil!)
    const taFollowRes = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'explain more',
        conversationId: taData.conversationId,
      }),
    });
    const taFollow = await taFollowRes.json();
    assert.equal(taFollow.detectedLanguage, 'ta');
    assert.equal(taFollow.ragDiagnostics.languageSource, 'preserved_followup');

    // 5. Manual language override (English prompt forced to Tamil)
    const manualRes = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Tell me about his projects.',
        language: 'ta',
      }),
    });
    const manualData = await manualRes.json();
    createdConvIds.push(manualData.conversationId);
    assert.equal(manualData.detectedLanguage, 'ta');
    assert.equal(manualData.ragDiagnostics.languageSource, 'manual');

    // Verify all 3 languages (EN/TA/Thanglish) retrieved identical verified project facts
    assert.equal(enData.sources[0].title, taData.sources[0].title);
    assert.equal(taData.sources[0].title, thanglishData.sources[0].title);

    console.log('All Phase 5 Multilingual AI Intelligence tests passed!', {
      languagesConfigured: langIds,
      consistentTopSource: enData.sources[0].title,
      followUpPreservedLang: taFollow.detectedLanguage,
      manualOverrideSource: manualData.ragDiagnostics.languageSource,
    });
  } finally {
    for (const id of createdItemIds) {
      await fetch(`${BASE_URL}/api/admin/knowledge/items/${id}`, {
        method: 'DELETE',
        headers: adminHeaders,
      }).catch(() => undefined);
    }
    for (const id of createdConvIds) {
      await fetch(`${BASE_URL}/api/chat/conversations/${id}`, { method: 'DELETE' }).catch(() => undefined);
    }
    child.kill('SIGTERM');
    mock.server.close();
  }
}

run().catch((err) => {
  console.error('Phase 5 multilingual test failed:', err);
  process.exit(1);
});
