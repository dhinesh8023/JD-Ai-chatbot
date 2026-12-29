import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const serverEntry = path.join(rootDir, 'apps', 'server', 'dist', 'index.js');
const runtimeConfigFile = path.join(
  rootDir,
  'apps',
  'server',
  '.local-data',
  'runtime-config.json'
);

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

function startMockOpenAIServer() {
  const server = http.createServer(async (req, res) => {
    if (req.url === '/v1/chat/completions' && req.method === 'POST') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const sys = body.messages?.find((m) => m.role === 'system')?.content ?? '';
      const isPersonal = sys.includes('PERSONALITY MODE (Personal)');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          model: body.model || 'gpt-4o-mini',
          choices: [
            {
              message: {
                content: isPersonal
                  ? 'Casual Personal Reply: Dhinesh built Campus Lost and Found 2.0 cleanly!'
                  : 'Structured Professional Reply: Dhinesh Jayavel engineered Campus Lost and Found 2.0 with React and Node.js.',
              },
            },
          ],
          usage: { prompt_tokens: 140, completion_tokens: 28, total_tokens: 168 },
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
        baseUrl: `http://127.0.0.1:${addr.port}/v1`,
      });
    });
  });
}

async function main() {
  let prevRuntimeConfig = null;
  try {
    prevRuntimeConfig = await fs.readFile(runtimeConfigFile, 'utf8');
  } catch {
    prevRuntimeConfig = null;
  }

  const mockAi = await startMockOpenAIServer();
  const port = 5069;
  const baseUrl = `http://127.0.0.1:${port}`;
  const adminEmail = 'phase7-verifier@jd-ai.local';
  const initialPassword = 'Phase7InitialPass!123';
  const rotatedPassword = 'Phase7RotatedPass!456';

  const proc = spawn('node', [serverEntry], {
    cwd: rootDir,
    env: {
      ...process.env,
      PORT: String(port),
      CORS_ORIGINS: 'http://127.0.0.1:5174',
      ADMIN_EMAIL: adminEmail,
      ADMIN_PASSWORD: initialPassword,
      AI_PROVIDER: 'openai',
      OPENAI_API_KEY: 'sk-phase7-test-secret-do-not-leak',
      OPENAI_BASE_URL: mockAi.baseUrl,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stderr = '';
  proc.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });

  try {
    await waitForServer(baseUrl);

    console.log('1) Verifying public registration block & protected route guards...');
    const regRes = await fetch(`${baseUrl}/api/admin/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'attacker@example.com', password: 'Password123' }),
    });
    assert.equal(regRes.status, 403);
    assert.equal((await regRes.json()).error.code, 'ADMIN_REGISTRATION_DISABLED');

    for (const protectedPath of [
      '/api/admin/overview',
      '/api/admin/config',
      '/api/admin/analytics',
      '/api/admin/conversations',
      '/api/admin/knowledge/items',
    ]) {
      const unauth = await fetch(`${baseUrl}${protectedPath}`);
      assert.equal(unauth.status, 401, `${protectedPath} must require auth`);
    }

    console.log('2) Verifying invalid login & valid admin login...');
    const badLogin = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: adminEmail, password: 'wrong-password' }),
    });
    assert.equal(badLogin.status, 401);

    const loginRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: adminEmail, password: initialPassword }),
    });
    assert.equal(loginRes.status, 200);
    const setCookie = loginRes.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes('jd_admin_session='));
    assert.ok(setCookie.includes('HttpOnly'));
    const loginBody = await loginRes.json();
    assert.equal(loginBody.authenticated, true);
    assert.equal(loginBody.admin.email, adminEmail);
    assert.ok(loginBody.sessionToken);

    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${loginBody.sessionToken}`,
    };

    const meRes = await fetch(`${baseUrl}/api/admin/auth/me`, {
      headers: { Cookie: setCookie.split(';')[0] },
    });
    assert.equal(meRes.status, 200);

    console.log('3) Verifying Overview, Analytics, and secret-safe Runtime Config...');
    const overview = await (await fetch(`${baseUrl}/api/admin/overview`, { headers: authHeaders })).json();
    assert.equal(typeof overview.totalConversations, 'number');
    assert.equal(typeof overview.totalKnowledgeEntries, 'number');
    assert.equal(typeof overview.indexedDocuments, 'number');

    const analytics = await (await fetch(`${baseUrl}/api/admin/analytics`, { headers: authHeaders })).json();
    assert.equal(analytics.knowledgeCategoryBreakdown.length, 13);

    const cfgRes = await fetch(`${baseUrl}/api/admin/config`, { headers: authHeaders });
    const cfgRaw = await cfgRes.text();
    assert.ok(!cfgRaw.includes('sk-phase7-test-secret-do-not-leak'), 'API secrets must NEVER reach browser');
    const cfg = JSON.parse(cfgRaw);
    assert.equal(cfg.ai.openaiKeyConfigured, true);
    assert.equal(cfg.security.publicAdminRegistration, false);

    const patchedCfg = await (
      await fetch(`${baseUrl}/api/admin/config`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          ai: { provider: 'openai', model: 'gpt-4o-mini-admin', temperature: 0.25 },
          personality: { customPersonaNotes: 'Admin verified persona note' },
          voice: { sttProvider: 'groq', sttModel: 'whisper-large-v3-turbo' },
        }),
      })
    ).json();
    assert.equal(patchedCfg.ai.model, 'gpt-4o-mini-admin');

    const voiceCfg = await (await fetch(`${baseUrl}/api/voice/config`)).json();
    assert.equal(voiceCfg.stt.provider, 'groq');

    console.log('4) Verifying Protected Admin Knowledge CRUD...');
    const created = await (
      await fetch(`${baseUrl}/api/admin/knowledge/items`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: 'Phase 7 Admin CRUD Verification Entry',
          category: 'achievements',
          content: 'Verified administrator CRUD workflow integration test item.',
          verificationStatus: 'verified',
          isPublic: true,
        }),
      })
    ).json();
    assert.ok(created.item.id);

    const deleted = await (
      await fetch(`${baseUrl}/api/admin/knowledge/items/${created.item.id}`, {
        method: 'DELETE',
        headers: authHeaders,
      })
    ).json();
    assert.equal(deleted.deleted, true);

    console.log('5) Verifying Admin AI Testing Playground & mode comparison...');
    const pgRes = await fetch(`${baseUrl}/api/admin/playground`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        question: 'Tell me about Campus Lost and Found 2.0.',
        mode: 'auto',
        language: 'en',
        compareModes: true,
      }),
    });
    assert.equal(pgRes.status, 200);
    const pg = await pgRes.json();
    assert.ok(pg.answer.includes('Campus Lost and Found 2.0'));
    assert.equal(pg.modeComparisons.length, 2);
    assert.ok(pg.modeComparisons[0].answer.includes('Casual Personal Reply'));
    assert.ok(pg.modeComparisons[1].answer.includes('Structured Professional Reply'));

    console.log('6) Verifying Audit Logs, Password Change & Session Logout...');
    const logs = await (
      await fetch(`${baseUrl}/api/admin/security/audit-logs`, { headers: authHeaders })
    ).json();
    assert.ok(logs.logs.some((l) => l.action === 'login_success'));
    assert.ok(logs.logs.some((l) => l.action === 'config_updated'));

    const chPassRes = await fetch(`${baseUrl}/api/admin/auth/change-password`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        currentPassword: initialPassword,
        newPassword: rotatedPassword,
      }),
    });
    assert.equal(chPassRes.status, 200);

    const logoutRes = await fetch(`${baseUrl}/api/admin/auth/logout`, {
      method: 'POST',
      headers: authHeaders,
    });
    assert.equal(logoutRes.status, 200);

    const expiredAfterLogout = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: authHeaders,
    });
    assert.equal(expiredAfterLogout.status, 401);

    console.log('PASS: All Phase 7 Admin Dashboard authentication, CRUD, config, playground & security tests passed.');
  } finally {
    proc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 300));
    mockAi.server.close();
    if (prevRuntimeConfig !== null) {
      await fs.writeFile(runtimeConfigFile, prevRuntimeConfig, 'utf8');
    } else {
      await fs.rm(runtimeConfigFile, { force: true });
    }
    if (stderr.trim()) {
      console.error('[server stderr]:', stderr.trim());
    }
  }
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
