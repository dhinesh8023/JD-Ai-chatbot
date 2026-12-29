import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

function startMockVoiceCloudServer() {
  const captured = { sttUrls: [], ttsBodies: [] };

  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);

    if (req.url === '/v1/audio/transcriptions' && req.method === 'POST') {
      captured.sttUrls.push(req.url);
      const rawText = raw.toString('utf8');
      const isTamil = rawText.includes('\r\n\r\nta\r\n') || rawText.includes('\n\nta\n');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          text: isTamil
            ? 'தினேஷ் ஜெயவேல் என்ன திட்டங்கள் செய்துள்ளார்?'
            : 'What projects has Dhinesh Jayavel developed?',
        })
      );
      return;
    }

    if (req.url === '/v1/audio/speech' && req.method === 'POST') {
      const body = JSON.parse(raw.toString('utf8'));
      captured.ttsBodies.push(body);
      res.writeHead(200, { 'Content-Type': 'audio/mpeg' });
      res.end(Buffer.from('ID3_MOCK_MP3_STREAM', 'utf8'));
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
        baseUrl: `http://127.0.0.1:${addr.port}/v1`,
      });
    });
  });
}

async function runWithServer(port, extraEnv, fn) {
  const baseUrl = `http://127.0.0.1:${port}`;
  const proc = spawn('node', [serverEntry], {
    cwd: rootDir,
    env: {
      ...process.env,
      PORT: String(port),
      CORS_ORIGINS: 'http://127.0.0.1:5173',
      ...extraEnv,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stderr = '';
  proc.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });

  try {
    await waitForServer(baseUrl);
    await fn(baseUrl);
  } finally {
    proc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 300));
    if (stderr.trim()) {
      console.error('[server stderr]:', stderr.trim());
    }
  }
}

async function main() {
  console.log('1) Testing default web-speech voice configuration & validation...');
  await runWithServer(5066, {
    STT_PROVIDER: 'web-speech',
    TTS_PROVIDER: 'web-speech',
    STT_API_KEY: '',
    TTS_API_KEY: '',
    OPENAI_API_KEY: '',
  }, async (baseUrl) => {
    const cfgRes = await fetch(`${baseUrl}/api/voice/config`);
    assert.equal(cfgRes.status, 200);
    const cfg = await cfgRes.json();
    assert.ok(cfg.phase.includes('Phase 6'));
    assert.equal(cfg.stt.provider, 'web-speech');
    assert.equal(cfg.stt.cloudConfigured, false);
    assert.equal(cfg.tts.provider, 'web-speech');
    assert.equal(cfg.tts.cloudConfigured, false);
    assert.ok(cfg.stt.supportedLocales.some((l) => l.code === 'ta-IN'));
    assert.ok(cfg.stt.supportedLocales.some((l) => l.code === 'en-IN'));
    assert.ok(Array.isArray(cfg.limitations) && cfg.limitations.length >= 2);

    // Missing audio file => 400
    const missingFileRes = await fetch(`${baseUrl}/api/voice/stt`, { method: 'POST' });
    assert.equal(missingFileRes.status, 400);
    const missingErr = await missingFileRes.json();
    assert.equal(missingErr.error.code, 'MISSING_AUDIO_FILE');

    // Valid audio upload in web-speech mode => honest 503 STT_PROVIDER_BROWSER_ONLY
    const form = new FormData();
    form.append('audio', new Blob(['fake-audio'], { type: 'audio/webm' }), 'sample.webm');
    const sttBrowserRes = await fetch(`${baseUrl}/api/voice/stt`, { method: 'POST', body: form });
    assert.equal(sttBrowserRes.status, 503);
    const sttBrowserErr = await sttBrowserRes.json();
    assert.equal(sttBrowserErr.error.code, 'STT_PROVIDER_BROWSER_ONLY');

    // Invalid empty TTS body => 400
    const ttsInvalidRes = await fetch(`${baseUrl}/api/voice/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '   ' }),
    });
    assert.equal(ttsInvalidRes.status, 400);

    // Valid TTS body in web-speech mode => honest 503 TTS_PROVIDER_BROWSER_ONLY
    const ttsBrowserRes = await fetch(`${baseUrl}/api/voice/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hello from JD-AI', speed: 1.0 }),
    });
    assert.equal(ttsBrowserRes.status, 503);
    const ttsBrowserErr = await ttsBrowserRes.json();
    assert.equal(ttsBrowserErr.error.code, 'TTS_PROVIDER_BROWSER_ONLY');
  });

  console.log('2) Testing cloud provider selected without API key => 503 NOT_CONFIGURED...');
  await runWithServer(5067, {
    STT_PROVIDER: 'openai',
    TTS_PROVIDER: 'openai',
    STT_API_KEY: '',
    TTS_API_KEY: '',
    OPENAI_API_KEY: '',
  }, async (baseUrl) => {
    const form = new FormData();
    form.append('audio', new Blob(['fake-audio'], { type: 'audio/webm' }), 'sample.webm');
    const sttRes = await fetch(`${baseUrl}/api/voice/stt`, { method: 'POST', body: form });
    assert.equal(sttRes.status, 503);
    assert.equal((await sttRes.json()).error.code, 'STT_NOT_CONFIGURED');

    const ttsRes = await fetch(`${baseUrl}/api/voice/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Testing unconfigured TTS' }),
    });
    assert.equal(ttsRes.status, 503);
    assert.equal((await ttsRes.json()).error.code, 'TTS_NOT_CONFIGURED');
  });

  console.log('3) Testing cloud STT (Tamil & English) and cloud TTS via mock OpenAI endpoints...');
  const mock = await startMockVoiceCloudServer();
  try {
    await runWithServer(5068, {
      STT_PROVIDER: 'openai',
      STT_API_KEY: 'mock-voice-key',
      STT_BASE_URL: mock.baseUrl,
      TTS_PROVIDER: 'openai',
      TTS_API_KEY: 'mock-voice-key',
      TTS_BASE_URL: mock.baseUrl,
    }, async (baseUrl) => {
      const cfg = await (await fetch(`${baseUrl}/api/voice/config`)).json();
      assert.equal(cfg.stt.cloudConfigured, true);
      assert.equal(cfg.tts.cloudConfigured, true);

      const enForm = new FormData();
      enForm.append('audio', new Blob(['fake-en'], { type: 'audio/webm' }), 'en.webm');
      enForm.append('language', 'en');
      const enRes = await fetch(`${baseUrl}/api/voice/stt`, { method: 'POST', body: enForm });
      assert.equal(enRes.status, 200);
      const enBody = await enRes.json();
      assert.ok(enBody.text.includes('Dhinesh Jayavel'));

      const taForm = new FormData();
      taForm.append('audio', new Blob(['fake-ta'], { type: 'audio/webm' }), 'ta.webm');
      taForm.append('language', 'ta');
      const taRes = await fetch(`${baseUrl}/api/voice/stt`, { method: 'POST', body: taForm });
      assert.equal(taRes.status, 200);
      const taBody = await taRes.json();
      assert.ok(taBody.text.includes('தினேஷ்'));

      const ttsRes = await fetch(`${baseUrl}/api/voice/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: 'Vanakkam! Dhinesh built Campus Lost and Found 2.0.',
          speed: 1.25,
          voiceId: 'nova',
        }),
      });
      assert.equal(ttsRes.status, 200);
      assert.equal(ttsRes.headers.get('content-type'), 'audio/mpeg');
      assert.equal(ttsRes.headers.get('x-voice-provider'), 'openai');
      const audioBytes = await ttsRes.text();
      assert.equal(audioBytes, 'ID3_MOCK_MP3_STREAM');
      assert.equal(mock.captured.ttsBodies[0].speed, 1.25);
      assert.equal(mock.captured.ttsBodies[0].voice, 'nova');
    });
  } finally {
    mock.server.close();
  }

  console.log('PASS: All Phase 6 Voice AI API & provider tests passed.');
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
