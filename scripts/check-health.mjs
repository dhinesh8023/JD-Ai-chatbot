import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const serverEntry = path.join(rootDir, 'apps', 'server', 'dist', 'index.js');

const PORT = 5055;
const BASE_URL = `http://127.0.0.1:${PORT}`;

async function waitForServer(timeoutMs = 10_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {
      // retry until server binds
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Server did not respond within ${timeoutMs}ms`);
}

async function run() {
  const child = spawn(process.execPath, [serverEntry], {
    cwd: rootDir,
    env: {
      ...process.env,
      PORT: String(PORT),
      NODE_ENV: 'test',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stderr = '';
  child.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });

  try {
    await waitForServer();

    const healthRes = await fetch(`${BASE_URL}/api/health`);
    assert.equal(healthRes.status, 200, 'GET /api/health must return 200');
    const health = await healthRes.json();
    assert.equal(health.status, 'ok');
    assert.equal(health.service, 'jd-ai-server');

    const chatStatusRes = await fetch(`${BASE_URL}/api/chat/status`);
    assert.equal(chatStatusRes.status, 200, 'GET /api/chat/status must return 200');

    const avatarRes = await fetch(`${BASE_URL}/api/avatar/config`);
    assert.equal(avatarRes.status, 200, 'GET /api/avatar/config must return 200');

    const dashRes = await fetch(`${BASE_URL}/api/dashboard/overview`);
    assert.equal(dashRes.status, 200, 'GET /api/dashboard/overview must return 200');

    // Validation test: empty message must return 400
    const badChatRes = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: '' }),
    });
    assert.equal(badChatRes.status, 400, 'Empty POST /api/chat must return 400');

    // Unconfigured AI test: valid body without LLM API key must return 503 (never fake 200)
    const unconfiguredChatRes = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Who is Dhinesh Jayavel?' }),
    });
    assert.equal(
      unconfiguredChatRes.status,
      503,
      'POST /api/chat without API key must return 503 AI_NOT_CONFIGURED'
    );

    console.log('All Phase 1 backend health & contract checks passed:', {
      healthStatus: health.status,
      phase: health.phase,
      supabaseStatus: health.dependencies.supabase.status,
      aiStatus: health.dependencies.ai.status,
    });
  } finally {
    child.kill('SIGTERM');
    if (stderr.trim()) {
      console.error('Server stderr:', stderr);
    }
  }
}

run().catch((err) => {
  console.error('Health check failed:', err);
  process.exit(1);
});
