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

function startMockGeminiServer() {
  const captured = [];

  const server = http.createServer(async (req, res) => {
    if (req.method === 'POST' && req.url?.includes(':generateContent')) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const sysPrompt = body.systemInstruction?.parts?.map((p) => p.text).join('\n') ?? '';
      const userText = body.contents?.[body.contents.length - 1]?.parts?.[0]?.text ?? '';
      const verifiedContext =
        sysPrompt.split('=== VERIFIED KNOWLEDGE CONTEXT ===')[1] ?? '';
      captured.push({ url: req.url, sysPrompt, userText });

      // Craft grounded response echoing exact URLs/facts present inside <verified_source>
      let text = 'Verified details are currently unavailable for that specific query.';
      if (sysPrompt.includes('UNAVAILABLE CONTEXT DIRECTIVE')) {
        text =
          'Detailed information for that unprovided detail is currently unavailable in verified JD-AI records.';
      } else if (
        verifiedContext.includes('https://github.com/dhinesh8023/Study-Material') &&
        userText.toLowerCase().includes('study material')
      ) {
        text =
          'Study Material GitHub: https://github.com/dhinesh8023/Study-Material | Live: https://study-material-6gje.vercel.app/';
      } else if (
        verifiedContext.includes('https://github.com/dhinesh8023/Intern_2') &&
        userText.toLowerCase().includes('intern')
      ) {
        text =
          'Internship Mini Builds GitHub: https://github.com/dhinesh8023/Intern_2 (mini builds completed during internship learning journey).';
      } else if (
        verifiedContext.includes('https://github.com/dhinesh8023/Campus-L-T') &&
        userText.toLowerCase().includes('campus')
      ) {
        text =
          'Campus-L-T GitHub: https://github.com/dhinesh8023/Campus-L-T | Live: https://campus-l-t-liard.vercel.app/';
      } else if (
        verifiedContext.includes('https://github.com/dhinesh8023/Jayavel-event-decorators') &&
        userText.toLowerCase().includes('jayavel')
      ) {
        text =
          'Jayavel Event Decorators GitHub: https://github.com/dhinesh8023/Jayavel-event-decorators (Jayavel Wedding Events and Catering website project).';
      } else if (
        verifiedContext.includes('https://github.com/dhinesh8023/Drive-with-Legal-using-AI') &&
        userText.toLowerCase().includes('legal')
      ) {
        text =
          'Drive with Legal AI GitHub: https://github.com/dhinesh8023/Drive-with-Legal-using-AI | Live: https://drive-legal-ai-gray.vercel.app/';
      } else if (verifiedContext.includes('https://dhinesh-profile-plum.vercel.app/')) {
        text =
          'Dhinesh has two portfolio versions: Previous Portfolio (https://dhinesh-profile-plum.vercel.app/) and Current Portfolio (https://dhinesh-jayavel-2.vercel.app/).';
      } else if (verifiedContext.includes('https://github.com/dhinesh8023')) {
        text =
          'GitHub: https://github.com/dhinesh8023 | LinkedIn: https://www.linkedin.com/in/dhinesh-j-129a66315';
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: 'model',
                parts: [{ text }],
              },
            },
          ],
          usageMetadata: {
            promptTokenCount: 180,
            candidatesTokenCount: 36,
            totalTokenCount: 216,
          },
        })
      );
      return;
    }

    res.writeHead(404).end();
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        captured,
        baseUrl: `http://127.0.0.1:${addr.port}/v1beta`,
      });
    });
  });
}

async function ask(baseUrl, message, conversationId) {
  const res = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      ...(conversationId ? { conversationId } : {}),
    }),
  });
  assert.equal(res.status, 200, `Chat failed for "${message}"`);
  return res.json();
}

async function main() {
  const mockGemini = await startMockGeminiServer();
  const port = 5071;
  const baseUrl = `http://127.0.0.1:${port}`;

  const proc = spawn('node', [serverEntry], {
    cwd: rootDir,
    env: {
      ...process.env,
      PORT: String(port),
      ADMIN_EMAIL: TEST_ADMIN_EMAIL,
      ADMIN_PASSWORD: TEST_ADMIN_PASSWORD,
      AI_PROVIDER: 'gemini',
      AI_MODEL: 'gemini-2.5-flash',
      GEMINI_API_KEY: 'mock-gemini-key',
      GEMINI_BASE_URL: mockGemini.baseUrl,
      EMBEDDING_PROVIDER: 'local',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let createdCustomId = null;
  let adminHeaders = {};

  try {
    await waitForServer(baseUrl);
    ({ headers: adminHeaders } = await loginTestAdmin(baseUrl));

    console.log('1) Verifying Gemini status & seeded personal identity + projects...');
    const status = await (await fetch(`${baseUrl}/api/chat/status`)).json();
    assert.equal(status.ready, true);
    assert.equal(status.activeProvider, 'gemini');

    console.log('2) Verifying Previous vs Current Portfolio distinction...');
    const portData = await ask(
      baseUrl,
      'Compare Dhinesh previous portfolio and current portfolio websites.'
    );
    assert.ok(portData.sources.some((s) => s.title.includes('Portfolio')));
    assert.ok(portData.message.content.includes('dhinesh-profile-plum.vercel.app'));
    assert.ok(portData.message.content.includes('dhinesh-jayavel-2.vercel.app'));

    console.log('3) Verifying all 5 projects retrieve exact GitHub repos & live URLs without confusion...');
    const study = await ask(baseUrl, 'Give GitHub repo and live URL for Study Material project.');
    assert.ok(study.sources[0].title.includes('Study Material'));
    assert.ok(study.message.content.includes('dhinesh8023/Study-Material'));
    assert.ok(study.message.content.includes('study-material-6gje.vercel.app'));

    const intern2 = await ask(baseUrl, 'Tell me about Internship Mini Builds Intern_2.');
    assert.ok(intern2.sources[0].title.includes('Internship Mini Builds'));
    assert.ok(intern2.message.content.includes('dhinesh8023/Intern_2'));

    const campus = await ask(baseUrl, 'Share GitHub repo and live URL of Campus-L-T.');
    assert.ok(campus.sources[0].title.includes('Campus-L-T'));
    assert.ok(campus.message.content.includes('dhinesh8023/Campus-L-T'));
    assert.ok(campus.message.content.includes('campus-l-t-liard.vercel.app'));

    const jayavel = await ask(baseUrl, 'Tell me about Jayavel Event Decorators project.');
    assert.ok(jayavel.sources[0].title.includes('Jayavel Event Decorators'));
    assert.ok(jayavel.message.content.includes('dhinesh8023/Jayavel-event-decorators'));

    const legal = await ask(baseUrl, 'Give GitHub repo and live website for Drive with Legal AI.');
    assert.ok(legal.sources[0].title.includes('Drive with Legal AI'));
    assert.ok(legal.message.content.includes('dhinesh8023/Drive-with-Legal-using-AI'));
    assert.ok(legal.message.content.includes('drive-legal-ai-gray.vercel.app'));

    console.log('4) Verifying flexible future ProjectDetails addition + follow-up context...');
    const created = await (
      await fetch(`${baseUrl}/api/admin/knowledge/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...adminHeaders },
        body: JSON.stringify({
          title: 'Project Future Spec Test',
          category: 'projects',
          content: 'Verified project record updated later with full technical breakdown.',
          verificationStatus: 'verified',
          isPublic: true,
          projectDetails: {
            problemStatement: 'Students struggle to find consolidated exam notes.',
            databaseDetails: 'Supabase PostgreSQL with row-level policies.',
            individualContributions: 'Built REST endpoints and React UI.',
            developmentStatus: 'completed',
          },
        }),
      })
    ).json();
    createdCustomId = created.item.id;

    const searchRes = await (
      await fetch(`${baseUrl}/api/knowledge/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: 'Project Future Spec Test Supabase PostgreSQL database',
          scope: 'public',
        }),
      })
    ).json();
    assert.ok(
      searchRes.matches.some((m) => m.chunk.content.includes('Supabase PostgreSQL with row-level policies')),
      'Newly added projectDetails must automatically serialize into searchable RAG chunks'
    );

    console.log('5) Verifying Gemini prompt enforces Section D rules...');
    const lastSys = mockGemini.captured[mockGemini.captured.length - 1].sysPrompt;
    assert.ok(lastSys.includes('dhinesh-profile-plum.vercel.app'));
    assert.ok(lastSys.includes('dhinesh-jayavel-2.vercel.app'));
    assert.ok(lastSys.includes('NEVER confuse or mix details between different projects'));

    console.log('PASS: Gemini + Personal AI Twin & Project Knowledge Base RAG integration verified.');
  } finally {
    if (createdCustomId) {
      await fetch(`${baseUrl}/api/admin/knowledge/items/${createdCustomId}`, {
        method: 'DELETE',
        headers: adminHeaders,
      }).catch(() => undefined);
    }
    proc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 300));
    mockGemini.server.close();
  }
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
