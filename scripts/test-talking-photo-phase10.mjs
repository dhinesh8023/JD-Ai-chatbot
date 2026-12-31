import assert from 'node:assert/strict';
import fs from 'node:fs';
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

async function main() {
  console.log('1) Verifying Three.js / WebGL removal in apps/web...');
  const webPkg = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'apps', 'web', 'package.json'), 'utf8')
  );
  assert.equal(webPkg.dependencies?.three, undefined, 'three must not remain in apps/web');
  assert.equal(webPkg.devDependencies?.['@types/three'], undefined, '@types/three must not remain');
  assert.equal(
    fs.existsSync(path.join(rootDir, 'apps', 'web', 'src', 'modules', 'avatar', 'ThreeTalkingPortrait.tsx')),
    false,
    'ThreeTalkingPortrait.tsx must be removed'
  );
  const normalPhotoCode = fs.readFileSync(
    path.join(rootDir, 'apps', 'web', 'src', 'modules', 'avatar', 'NormalTalkingPhoto.tsx'),
    'utf8'
  );
  assert.ok(normalPhotoCode.includes("getContext('2d')"), 'NormalTalkingPhoto must use 2D canvas');
  assert.ok(!normalPhotoCode.includes('WebGLRenderer') && !normalPhotoCode.includes("from 'three'"));
  assert.ok(
    fs.existsSync(path.join(rootDir, 'apps', 'web', 'public', 'assets', 'portrait', 'dhinesh-portrait.jpg')),
    'Default personal photograph asset must exist'
  );

  const distAssetsDir = path.join(rootDir, 'apps', 'web', 'dist', 'assets');
  if (fs.existsSync(distAssetsDir)) {
    const builtFiles = fs.readdirSync(distAssetsDir);
    assert.ok(
      !builtFiles.some((f) => f.includes('three-vendor')),
      'three-vendor bundle chunk must not exist after build'
    );
  }

  console.log('2) Verifying Phase 10 /api/avatar/config returns 2D Normal Talking Personal Photo...');
  const port = 5074;
  const serverUrl = `http://127.0.0.1:${port}`;
  const proc = spawn('node', [serverEntry], {
    cwd: rootDir,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      ADMIN_EMAIL: TEST_ADMIN_EMAIL,
      ADMIN_PASSWORD: TEST_ADMIN_PASSWORD,
      EMBEDDING_PROVIDER: 'local',
      SUPABASE_URL: '',
      SUPABASE_ANON_KEY: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await waitForServer(serverUrl);
    const res = await fetch(`${serverUrl}/api/avatar/config`);
    assert.equal(res.status, 200);
    const cfg = await res.json();
    assert.equal(cfg.activeMode, 'photo');
    assert.equal(cfg.model3dUrl, null);
    assert.equal(cfg.realPhotoUrl, '/assets/portrait/dhinesh-portrait.jpg');
    assert.equal(cfg.staticFallbackEnabled, true);
    assert.equal(cfg.lipSyncSupported, true);
    assert.ok(cfg.landmarks?.mouth && cfg.landmarks?.leftEye && cfg.landmarks?.rightEye);
    console.log('ALL PHASE 10 NORMAL TALKING PHOTO CHECKS PASSED.');
  } finally {
    proc.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
