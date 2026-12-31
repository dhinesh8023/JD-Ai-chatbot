import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  TEST_ADMIN_EMAIL,
  TEST_ADMIN_PASSWORD,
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
  throw new Error(`Server did not respond within ${timeoutMs}ms`);
}

function startMockVoiceCloudServer() {
  const server = http.createServer(async (req, res) => {
    if (req.method === 'POST' && req.url?.includes('/audio/transcriptions')) {
      for await (const _chunk of req) {
        // consume stream
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ text: 'Dhinesh oda projects enna?' }));
      return;
    }
    if (req.method === 'POST' && req.url?.includes('/audio/speech')) {
      res.writeHead(200, { 'Content-Type': 'audio/mpeg' });
      res.end(Buffer.from('ID3-mock-audio-stream'));
      return;
    }
    res.writeHead(404).end();
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function main() {
  const cloud = await startMockVoiceCloudServer();
  const port = 5075;
  const serverUrl = `http://127.0.0.1:${port}`;
  const proc = spawn('node', [serverEntry], {
    cwd: rootDir,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      ADMIN_EMAIL: TEST_ADMIN_EMAIL,
      ADMIN_PASSWORD: TEST_ADMIN_PASSWORD,
      STT_PROVIDER: 'openai',
      STT_API_KEY: 'mock-stt-key',
      STT_BASE_URL: cloud.baseUrl,
      TTS_PROVIDER: 'openai',
      TTS_API_KEY: 'mock-tts-key',
      TTS_BASE_URL: cloud.baseUrl,
      EMBEDDING_PROVIDER: 'local',
      SUPABASE_URL: '',
      SUPABASE_ANON_KEY: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await waitForServer(serverUrl);
    console.log('1) Verifying GET /api/voice/config includes audioRetention=none & locales...');
    const cfgRes = await fetch(`${serverUrl}/api/voice/config`);
    assert.equal(cfgRes.status, 200);
    const cfg = await cfgRes.json();
    assert.equal(cfg.audioRetention, 'none');
    assert.ok(cfg.stt.supportedLocales.some((l) => l.code === 'ta-IN'));
    assert.ok(cfg.stt.supportedLocales.some((l) => l.code === 'en-IN'));

    console.log('2) Verifying explicit voice consent rejection (X-Voice-Consent: denied)...');
    const deniedForm = new FormData();
    deniedForm.append('audio', new Blob(['mock'], { type: 'audio/webm' }), 'test.webm');
    const deniedRes = await fetch(`${serverUrl}/api/voice/stt`, {
      method: 'POST',
      headers: { 'X-Voice-Consent': 'denied' },
      body: deniedForm,
    });
    assert.equal(deniedRes.status, 403);

    console.log('3) Verifying transient STT transcription returns X-Audio-Retention=none...');
    const okForm = new FormData();
    okForm.append('audio', new Blob(['mock-audio'], { type: 'audio/webm' }), 'test.webm');
    okForm.append('language', 'ta');
    const sttRes = await fetch(`${serverUrl}/api/voice/stt`, {
      method: 'POST',
      headers: { 'X-Voice-Consent': 'transient-only' },
      body: okForm,
    });
    assert.equal(sttRes.status, 200);
    assert.equal(sttRes.headers.get('x-audio-retention'), 'none');
    const sttData = await sttRes.json();
    assert.equal(sttData.audioRetained, false);
    assert.equal(sttData.text, 'Dhinesh oda projects enna?');

    console.log('4) Verifying TTS synthesis endpoint...');
    const ttsRes = await fetch(`${serverUrl}/api/voice/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hello from JD-AI Talking Photo', speed: 1.0 }),
    });
    assert.equal(ttsRes.status, 200);
    const audioBuf = Buffer.from(await ttsRes.arrayBuffer());
    assert.ok(audioBuf.length > 0);

    console.log('ALL PHASE 11 VOICE CONVERSATION CHECKS PASSED.');
  } finally {
    proc.kill('SIGTERM');
    cloud.server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
