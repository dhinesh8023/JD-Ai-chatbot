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

const SERVER_PORT = 5063;
const BASE_URL = `http://127.0.0.1:${SERVER_PORT}`;

async function waitForServer(timeoutMs = 10_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Server did not respond within ${timeoutMs}ms`);
}

function startMockStreamingLLM() {
  const server = http.createServer(async (req, res) => {
    if (req.url !== '/v1/chat/completions' || req.method !== 'POST') {
      res.writeHead(404).end();
      return;
    }

    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const sysPrompt = body.messages?.find((m) => m.role === 'system')?.content ?? '';
    const lastUser = [...(body.messages ?? [])].reverse().find((m) => m.role === 'user')?.content ?? '';

    const reply = `Phase 4 Grounded Reply (${body.messages.length} msgs): ${lastUser}`;

    if (body.stream) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
      });
      const words = reply.split(' ');
      for (const word of words) {
        res.write(
          `data: ${JSON.stringify({
            model: 'mock-gpt-4o-mini',
            choices: [{ delta: { content: `${word} ` } }],
          })}\n\n`
        );
      }
      res.write(
        `data: ${JSON.stringify({
          model: 'mock-gpt-4o-mini',
          choices: [],
          usage: { prompt_tokens: 140, completion_tokens: 30, total_tokens: 170 },
        })}\n\n`
      );
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    }

    const modeHint = sysPrompt.includes('PERSONALITY MODE (Personal)')
      ? 'personal'
      : 'professional';

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        model: 'mock-gpt-4o-mini',
        choices: [{ message: { content: `[${modeHint}] ${reply}` } }],
        usage: { prompt_tokens: 140, completion_tokens: 32, total_tokens: 172 },
      })
    );
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: typeof addr === 'object' && addr ? addr.port : 0 });
    });
  });
}

async function run() {
  const { server: mockLlm, port: mockPort } = await startMockStreamingLLM();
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
      OPENAI_API_KEY: 'test-phase4-key',
      OPENAI_BASE_URL: `http://127.0.0.1:${mockPort}/v1`,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const createdItemIds = [];
  const createdConvIds = [];
  const sessionA = 'phase4-session-a';
  const sessionB = 'phase4-session-b';
  let adminHeaders = {};

  try {
    await waitForServer();
    ({ headers: adminHeaders } = await loginTestAdmin(BASE_URL));

    // Seed verified project & hobbies items
    for (const item of [
      {
        title: 'Campus Lost and Found 2.0',
        category: 'projects',
        content:
          'Dhinesh Jayavel built Campus Lost and Found using React, TypeScript, Node.js, Express, and Supabase PostgreSQL.',
        verificationStatus: 'verified',
        isPublic: true,
      },
      {
        title: 'Hobbies and AI Exploration',
        category: 'hobbies_and_interests',
        content:
          'Dhinesh enjoys exploring open-source AI tools, UI design systems, and tech communities in his free time.',
        verificationStatus: 'verified',
        isPublic: true,
      },
    ]) {
      const r = await fetch(`${BASE_URL}/api/admin/knowledge/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...adminHeaders },
        body: JSON.stringify(item),
      });
      assert.equal(r.status, 201);
      const data = await r.json();
      createdItemIds.push(data.item.id);
    }

    // Opt-in long-term visitor memory for sessionA
    const memEnable = await fetch(`${BASE_URL}/api/chat/memory/${sessionA}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allowLongTermMemory: true }),
    });
    assert.equal(memEnable.status, 200);

    // 1. Multi-turn context: Turn 1 (Campus Lost and Found)
    const t1Res = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Tell me about Campus Lost and Found.',
        sessionId: sessionA,
        mode: 'auto',
      }),
    });
    if (t1Res.status !== 200) {
      throw new Error(`Turn 1 failed (${t1Res.status}): ${await t1Res.text()}`);
    }
    const t1 = await t1Res.json();
    createdConvIds.push(t1.conversationId);
    assert.equal(t1.ragDiagnostics.activeTopic, 'Campus Lost and Found');
    assert.ok(t1.followUpSuggestions.length >= 2);

    // 2. Follow-up using pronoun "he" & implicit reference
    const t2Res = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Which technologies did he use? visitor-ephemeral-note-xyz',
        conversationId: t1.conversationId,
        sessionId: sessionA,
        mode: 'auto',
      }),
    });
    assert.equal(t2Res.status, 200);
    const t2 = await t2Res.json();
    assert.equal(t2.ragDiagnostics.activeTopic, 'Campus Lost and Found');
    assert.ok(
      t2.ragDiagnostics.resolvedQuery.includes('Campus Lost and Found'),
      'Follow-up query must resolve implicit active topic'
    );
    assert.ok(t2.sources.some((s) => s.title.includes('Campus Lost and Found')));
    assert.ok(t2.conversation.summary?.includes('Campus Lost and Found'));

    // 3. Topic shift to hobbies (Automatic mode -> personal)
    const t3Res = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'What are his hobbies?',
        conversationId: t1.conversationId,
        sessionId: sessionA,
        mode: 'auto',
      }),
    });
    assert.equal(t3Res.status, 200);
    const t3 = await t3Res.json();
    assert.equal(t3.ragDiagnostics.topicShifted, true);
    assert.equal(t3.effectiveMode, 'personal');

    // 4. Verify visitor message did NOT pollute Dhinesh's knowledge base
    const kbCheck = await fetch(`${BASE_URL}/api/admin/knowledge/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...adminHeaders },
      body: JSON.stringify({ query: 'visitor-ephemeral-note-xyz', scope: 'admin' }),
    });
    const kbData = await kbCheck.json();
    assert.equal(kbData.totalMatches, 0, 'Visitor chat must NEVER enter public KB');

    // 5. Rename, Search, Feedback, Regenerate
    const renameRes = await fetch(
      `${BASE_URL}/api/chat/conversations/${t1.conversationId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Campus Project & Hobbies', sessionId: sessionA }),
      }
    );
    assert.equal(renameRes.status, 200);

    const searchConvRes = await fetch(
      `${BASE_URL}/api/chat/conversations?sessionId=${sessionA}&q=Campus%20Project`
    );
    const searchConvData = await searchConvRes.json();
    assert.equal(searchConvData.conversations.length, 1);

    const fbRes = await fetch(
      `${BASE_URL}/api/chat/conversations/${t1.conversationId}/messages/${t3.message.id}/feedback`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feedback: 'up', sessionId: sessionA }),
      }
    );
    assert.equal(fbRes.status, 200);
    const fbData = await fbRes.json();
    assert.equal(fbData.message.feedback, 'up');

    const regenRes = await fetch(`${BASE_URL}/api/chat/regenerate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: t1.conversationId,
        assistantMessageId: t3.message.id,
        sessionId: sessionA,
        mode: 'professional',
      }),
    });
    assert.equal(regenRes.status, 200);
    const regenData = await regenRes.json();
    assert.equal(regenData.message.regeneratedFromId, t3.message.id);
    assert.equal(regenData.effectiveMode, 'professional');

    // 6. Conversation isolation (sessionB cannot read sessionA's conversation)
    const isoRes = await fetch(
      `${BASE_URL}/api/chat/conversations/${t1.conversationId}?sessionId=${sessionB}`
    );
    assert.equal(isoRes.status, 404, 'Session B must not access Session A conversation');

    // 7. Streaming SSE endpoint (/api/chat/stream)
    const streamRes = await fetch(`${BASE_URL}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Tell me about Campus Lost and Found.',
        sessionId: sessionA,
        mode: 'professional',
      }),
    });
    assert.equal(streamRes.status, 200);
    const sseText = await streamRes.text();
    assert.ok(sseText.includes('event: meta'));
    assert.ok(sseText.includes('event: delta'));
    assert.ok(sseText.includes('event: done'));
    const doneMatch = sseText.match(/event: done\ndata: (.+)\n/);
    if (doneMatch?.[1]) {
      const doneObj = JSON.parse(doneMatch[1]);
      createdConvIds.push(doneObj.response.conversationId);
    }

    // 8. Clear conversation + Delete long-term visitor memory
    const clearRes = await fetch(
      `${BASE_URL}/api/chat/conversations/${t1.conversationId}/clear`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: sessionA }),
      }
    );
    assert.equal(clearRes.status, 200);
    const cleared = await clearRes.json();
    assert.equal(cleared.conversation.messageCount, 0);

    const delMemRes = await fetch(`${BASE_URL}/api/chat/memory/${sessionA}`, {
      method: 'DELETE',
    });
    assert.equal(delMemRes.status, 200);
    const delMem = await delMemRes.json();
    assert.equal(delMem.memory.rememberedTopics.length, 0);
    assert.equal(delMem.memory.allowLongTermMemory, false);

    console.log('All Phase 4 Conversation Intelligence & Memory tests passed!', {
      followUpResolvedQuery: t2.ragDiagnostics.resolvedQuery,
      topicShiftDetected: t3.ragDiagnostics.topicShifted,
      regeneratedFrom: regenData.message.regeneratedFromId,
      streamingVerified: true,
      sessionIsolationVerified: true,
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
    await fetch(`${BASE_URL}/api/chat/memory/${sessionA}`, { method: 'DELETE' }).catch(() => undefined);
    child.kill('SIGTERM');
    mockLlm.close();
  }
}

run().catch((err) => {
  console.error('Phase 4 memory test failed:', err);
  process.exit(1);
});
