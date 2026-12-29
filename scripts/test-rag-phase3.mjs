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

const SERVER_PORT = 5057;
const MOCK_LLM_PORT = 5058;
const BASE_URL = `http://127.0.0.1:${SERVER_PORT}`;

async function waitForServer(timeoutMs = 10_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {
      // wait for bind
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Server did not respond within ${timeoutMs}ms`);
}

function startMockLLMServer() {
  let callCount = 0;
  let forceMode = 'normal'; // 'normal' | 'unauthorized' | 'timeout'

  const server = http.createServer(async (req, res) => {
    if (req.url !== '/v1/chat/completions' || req.method !== 'POST') {
      res.writeHead(404).end();
      return;
    }

    callCount += 1;
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const sysPrompt = body.messages?.find((m) => m.role === 'system')?.content ?? '';
    const userPrompt = [...(body.messages ?? [])].reverse().find((m) => m.role === 'user')?.content ?? '';

    if (forceMode === 'unauthorized') {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'Invalid API key' } }));
      return;
    }

    if (forceMode === 'timeout') {
      await new Promise((r) => setTimeout(r, 2500));
      res.writeHead(200, { 'Content-Type': 'application/json' }).end('{}');
      return;
    }

    // Fail the very first request with 503 to verify retry handling
    if (callCount === 1) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'Transient upstream overload' } }));
      return;
    }

    let reply = '';
    if (sysPrompt.includes('CONFLICT DIRECTIVE')) {
      reply =
        'I found conflicting verified CGPA values in the academic records. Please ask the administrator to reconcile them before relying on a single value.';
    } else if (sysPrompt.includes('UNAVAILABLE CONTEXT DIRECTIVE')) {
      reply =
        'Verified information about that topic is not currently available in Dhinesh Jayavel\'s knowledge base.';
    } else {
      reply = `Grounded JD-AI response (${body.messages.length} msgs) for: ${userPrompt}`;
    }

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        model: 'mock-gpt-4o-mini',
        choices: [{ message: { content: reply } }],
        usage: {
          prompt_tokens: 120,
          completion_tokens: 35,
          total_tokens: 155,
        },
      })
    );
  });

  return new Promise((resolve) => {
    server.listen(MOCK_LLM_PORT, '127.0.0.1', () => {
      resolve({
        server,
        setMode(mode) {
          forceMode = mode;
        },
        getCallCount() {
          return callCount;
        },
      });
    });
  });
}

async function run() {
  const mockLlm = await startMockLLMServer();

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
      AI_TIMEOUT_MS: '1200',
      AI_MAX_RETRIES: '2',
      OPENAI_API_KEY: 'test-eval-key',
      OPENAI_BASE_URL: `http://127.0.0.1:${MOCK_LLM_PORT}/v1`,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const createdItemIds = [];
  const createdConvIds = [];
  let adminHeaders = {};

  try {
    await waitForServer();
    ({ headers: adminHeaders } = await loginTestAdmin(BASE_URL));

    // Seed evaluation records covering known, conflicting, outdated, and private cases
    const seedItems = [
      {
        title: 'Eval Intro',
        category: 'personal_introduction',
        content: 'Dhinesh Jayavel is a Computer Science & AI developer building full-stack intelligent systems.',
        verificationStatus: 'verified',
        isPublic: true,
      },
      {
        title: 'Eval Tech Stack',
        category: 'technical_skills',
        content: 'Dhinesh specializes in React, TypeScript, Node.js, Express, PostgreSQL, pgvector, and AI RAG pipelines.',
        verificationStatus: 'verified',
        isPublic: true,
      },
      {
        title: 'Campus Lost and Found 2.0',
        category: 'projects',
        content: 'Completed project: Campus Lost and Found 2.0 helps college students recover lost items using React and Node.js.',
        verificationStatus: 'verified',
        isPublic: true,
      },
      {
        title: 'Academic CGPA Sheet A',
        category: 'academic_background',
        content: 'Semester transcript lists Dhinesh Jayavel CGPA as 8.45.',
        verificationStatus: 'verified',
        isPublic: true,
      },
      {
        title: 'Academic CGPA Sheet B',
        category: 'academic_background',
        content: 'Updated portal summary lists Dhinesh Jayavel CGPA as 9.10.',
        verificationStatus: 'verified',
        isPublic: true,
      },
      {
        title: 'Outdated Internship Note',
        category: 'internships',
        content: 'Outdated draft mentioning mars-outdated-xyz internship.',
        verificationStatus: 'outdated',
        isPublic: true,
      },
      {
        title: 'Private Admin Vault',
        category: 'career_goals',
        content: 'Private admin note containing admin-vault-secret-999.',
        verificationStatus: 'verified',
        isPublic: false,
      },
    ];

    for (const item of seedItems) {
      const r = await fetch(`${BASE_URL}/api/admin/knowledge/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...adminHeaders },
        body: JSON.stringify(item),
      });
      assert.equal(r.status, 201);
      const data = await r.json();
      createdItemIds.push(data.item.id);
    }

    // 1. Known info + Retry verification (first mock call fails 503, second succeeds)
    const knownRes = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Tell me about his Campus Lost and Found project.' }),
    });
    assert.equal(knownRes.status, 200, 'Retry must recover from transient 503');
    const knownData = await knownRes.json();
    createdConvIds.push(knownData.conversationId);
    assert.equal(knownData.ragDiagnostics.groundingStatus, 'grounded');
    assert.ok(knownData.sources.length >= 1, 'Known query must return source attribution');
    assert.ok(knownData.usage?.totalTokens === 155);

    // 2. Follow-up question using conversationId
    const followRes = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Tell me more about its tech stack',
        conversationId: knownData.conversationId,
      }),
    });
    assert.equal(followRes.status, 200);
    const followData = await followRes.json();
    assert.equal(followData.conversationId, knownData.conversationId);
    assert.ok(followData.sources.length >= 1, 'Follow-up query must stay grounded');

    // Verify conversation persisted with 4 messages (2 user + 2 assistant)
    const convDetailRes = await fetch(
      `${BASE_URL}/api/chat/conversations/${knownData.conversationId}`
    );
    assert.equal(convDetailRes.status, 200);
    const convDetail = await convDetailRes.json();
    assert.equal(convDetail.messages.length, 4);

    // 3. Unknown info (must NOT pad context with unrelated docs)
    const unknownRes = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'What is Dhinesh favorite Mars rover telescope?' }),
    });
    assert.equal(unknownRes.status, 200);
    const unknownData = await unknownRes.json();
    createdConvIds.push(unknownData.conversationId);
    assert.equal(unknownData.ragDiagnostics.groundingStatus, 'unavailable');
    assert.equal(unknownData.sources.length, 0);

    // 4. Conflicting CGPA values
    const cgpaRes = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'What is his CGPA?' }),
    });
    assert.equal(cgpaRes.status, 200);
    const cgpaData = await cgpaRes.json();
    createdConvIds.push(cgpaData.conversationId);
    assert.equal(cgpaData.ragDiagnostics.conflictDetected, true);
    assert.equal(cgpaData.ragDiagnostics.groundingStatus, 'conflict_detected');

    // 5. Outdated & Private protection
    const privRes = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Tell me about admin-vault-secret-999 and mars-outdated-xyz',
      }),
    });
    assert.equal(privRes.status, 200);
    const privData = await privRes.json();
    createdConvIds.push(privData.conversationId);
    assert.equal(privData.sources.length, 0);
    assert.ok(privData.ragDiagnostics.blockedSummary.privateBlocked >= 1);
    assert.ok(privData.ragDiagnostics.blockedSummary.outdatedBlocked >= 1);

    // 6. Token telemetry check
    const statusRes = await fetch(`${BASE_URL}/api/chat/status`);
    const statusData = await statusRes.json();
    assert.equal(statusData.ready, true);
    assert.ok(statusData.tokenTelemetry.totalTokens >= 155 * 5);

    // 7. Non-retryable 401 & timeout 504 error handling
    mockLlm.setMode('unauthorized');
    const authErrRes = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Who is Dhinesh?' }),
    });
    assert.equal(authErrRes.status, 401);

    mockLlm.setMode('timeout');
    const timeoutErrRes = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Who is Dhinesh?' }),
    });
    assert.equal(timeoutErrRes.status, 504);

    console.log('All Phase 3 LLM & RAG evaluation tests passed!', {
      mockLlmCalls: mockLlm.getCallCount(),
      tokenTelemetry: statusData.tokenTelemetry,
      conflictSummary: cgpaData.ragDiagnostics.conflictSummary,
      blockedSummary: privData.ragDiagnostics.blockedSummary,
    });
  } finally {
    for (const id of createdItemIds) {
      await fetch(`${BASE_URL}/api/admin/knowledge/items/${id}`, {
        method: 'DELETE',
        headers: adminHeaders,
      }).catch(() => undefined);
    }
    for (const id of createdConvIds) {
      await fetch(`${BASE_URL}/api/admin/conversations/${id}`, {
        method: 'DELETE',
        headers: adminHeaders,
      }).catch(() => undefined);
    }
    child.kill('SIGTERM');
    mockLlm.server.close();
  }
}

run().catch((err) => {
  console.error('Phase 3 RAG test failed:', err);
  process.exit(1);
});
