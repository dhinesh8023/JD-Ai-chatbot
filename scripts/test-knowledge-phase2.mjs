import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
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
const localDataDir = path.join(rootDir, 'apps', 'server', '.local-data');

const PORT = 5056;
const BASE_URL = `http://127.0.0.1:${PORT}`;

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

async function run() {
  // Use isolated clean test data folder by backing up or cleaning test records after
  const child = spawn(process.execPath, [serverEntry], {
    cwd: rootDir,
    env: {
      ...process.env,
      PORT: String(PORT),
      NODE_ENV: 'test',
      ADMIN_EMAIL: TEST_ADMIN_EMAIL,
      ADMIN_PASSWORD: TEST_ADMIN_PASSWORD,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const createdItemIds = [];
  const createdDocIds = [];
  let adminHeaders = {};

  try {
    await waitForServer();

    // Public visitors must be blocked from creating or deleting knowledge
    const unauthCreate = await fetch(`${BASE_URL}/api/knowledge/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Unauthorized Intrusion',
        category: 'projects',
        content: 'Should be rejected.',
      }),
    });
    assert.equal(unauthCreate.status, 401, 'Public visitors must NOT modify knowledge');

    ({ headers: adminHeaders } = await loginTestAdmin(BASE_URL));

    // 1. Verify all 13 categories exist
    const catRes = await fetch(`${BASE_URL}/api/knowledge/categories`);
    assert.equal(catRes.status, 200);
    const catData = await catRes.json();
    assert.equal(catData.categories.length, 13, 'Must support all 13 knowledge categories');

    // 2. Create verified + public item as admin
    const createVerified = await fetch(`${BASE_URL}/api/admin/knowledge/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...adminHeaders },
      body: JSON.stringify({
        title: 'Test Verified React Project',
        category: 'projects',
        content: 'Dhinesh built Campus Lost and Found using React, TypeScript, and Node.js.',
        tags: ['React', 'Node.js'],
        verificationStatus: 'verified',
        isPublic: true,
      }),
    });
    assert.equal(createVerified.status, 201);
    const { item: verifiedItem } = await createVerified.json();
    createdItemIds.push(verifiedItem.id);
    assert.ok(verifiedItem.chunkCount >= 1, 'Verified item must sync at least 1 chunk');

    // 3. Edit verified item and verify synchronization
    const updateVerified = await fetch(`${BASE_URL}/api/admin/knowledge/items/${verifiedItem.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...adminHeaders },
      body: JSON.stringify({
        content:
          'Dhinesh built Campus Lost and Found 2.0 using React, TypeScript, Express, and Supabase PostgreSQL.',
      }),
    });
    assert.equal(updateVerified.status, 200);
    const detailsAfterEdit = await fetch(`${BASE_URL}/api/knowledge/items/${verifiedItem.id}`);
    const detailsJson = await detailsAfterEdit.json();
    assert.ok(
      detailsJson.chunks.some((c) => c.content.includes('Supabase PostgreSQL')),
      'Updated content must be synchronized into chunks'
    );

    // 4. Create unverified, outdated, and private items with shared keyword "quantum-secret-token"
    for (const variant of [
      { title: 'Unverified Draft', verificationStatus: 'unverified', isPublic: true },
      { title: 'Outdated Record', verificationStatus: 'outdated', isPublic: true },
      { title: 'Private Note', verificationStatus: 'verified', isPublic: false },
    ]) {
      const r = await fetch(`${BASE_URL}/api/admin/knowledge/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...adminHeaders },
        body: JSON.stringify({
          title: variant.title,
          category: 'career_goals',
          content: `Confidential or unverified entry containing quantum-secret-token for ${variant.title}.`,
          verificationStatus: variant.verificationStatus,
          isPublic: variant.isPublic,
        }),
      });
      assert.equal(r.status, 201);
      const body = await r.json();
      createdItemIds.push(body.item.id);
    }

    // 5. Public search must block unverified, outdated, and private items
    const publicSecretSearch = await fetch(`${BASE_URL}/api/knowledge/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'quantum-secret-token', scope: 'public' }),
    });
    assert.equal(publicSecretSearch.status, 200);
    const pubSecretData = await publicSecretSearch.json();
    assert.equal(
      pubSecretData.totalMatches,
      0,
      'Public search must NEVER return unverified, outdated, or private chunks'
    );
    assert.ok(pubSecretData.blockedSummary.privateBlocked >= 1);
    assert.ok(pubSecretData.blockedSummary.unverifiedBlocked >= 1);
    assert.ok(pubSecretData.blockedSummary.outdatedBlocked >= 1);

    // 6. Admin search can preview them (and public scope: 'admin' is rejected)
    const unauthAdminSearch = await fetch(`${BASE_URL}/api/knowledge/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'quantum-secret-token', scope: 'admin' }),
    });
    assert.equal(unauthAdminSearch.status, 401);

    const adminSecretSearch = await fetch(`${BASE_URL}/api/admin/knowledge/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...adminHeaders },
      body: JSON.stringify({ query: 'quantum-secret-token', scope: 'admin' }),
    });
    assert.equal(adminSecretSearch.status, 200);
    const adminSecretData = await adminSecretSearch.json();
    assert.equal(adminSecretData.totalMatches, 3, 'Admin scope must inspect all 3 blocked records');

    // 7. Upload valid TXT document and verify 10-step pipeline
    const fd = new FormData();
    const resumeBlob = new Blob(
      [
        'Dhinesh Jayavel Resume\n\nTechnical Skills: TypeScript, React, Node.js, Express, Supabase PostgreSQL, pgvector.\n\nInternship: Full-Stack AI Engineering Intern building RAG chatbots.',
      ],
      { type: 'text/plain' }
    );
    fd.append('file', resumeBlob, 'dhinesh-test-resume.txt');
    fd.append('title', 'Test Resume TXT');
    fd.append('sourceCategory', 'resume');
    fd.append('category', 'professional_experience');
    fd.append('verificationStatus', 'verified');
    fd.append('isPublic', 'true');

    const uploadRes = await fetch(`${BASE_URL}/api/admin/knowledge/documents`, {
      method: 'POST',
      headers: adminHeaders,
      body: fd,
    });
    assert.equal(uploadRes.status, 201);
    const uploaded = await uploadRes.json();
    createdDocIds.push(uploaded.document.id);
    assert.equal(uploaded.document.status, 'indexed');
    assert.equal(uploaded.document.pipelineSteps.length, 10);
    assert.ok(uploaded.chunks.length >= 1);
    assert.equal(uploaded.chunks[0].documentId, uploaded.document.id);

    // 8. Reject unsupported file upload
    const badFd = new FormData();
    badFd.append('file', new Blob(['binary'], { type: 'application/octet-stream' }), 'malware.exe');
    const badUpload = await fetch(`${BASE_URL}/api/admin/knowledge/documents`, {
      method: 'POST',
      headers: adminHeaders,
      body: badFd,
    });
    assert.equal(badUpload.status, 400);

    // 9. Public search finds verified document & verified item
    const pubSearch = await fetch(`${BASE_URL}/api/knowledge/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'Campus Lost and Found Supabase PostgreSQL', scope: 'public' }),
    });
    const pubData = await pubSearch.json();
    assert.ok(pubData.totalMatches >= 1, 'Public search must retrieve verified public match');

    console.log('All Phase 2 Knowledge Management tests passed!', {
      categories: catData.categories.length,
      docPipelineSteps: uploaded.document.pipelineSteps.length,
      blockedSummary: pubSecretData.blockedSummary,
      publicMatches: pubData.totalMatches,
    });
  } finally {
    // Cleanup created test records so local store stays clean
    for (const id of createdItemIds) {
      await fetch(`${BASE_URL}/api/admin/knowledge/items/${id}`, {
        method: 'DELETE',
        headers: adminHeaders,
      }).catch(() => undefined);
    }
    for (const id of createdDocIds) {
      await fetch(`${BASE_URL}/api/admin/knowledge/documents/${id}`, {
        method: 'DELETE',
        headers: adminHeaders,
      }).catch(() => undefined);
    }
    child.kill('SIGTERM');
    await fs.access(localDataDir).catch(() => undefined);
  }
}

run().catch((err) => {
  console.error('Phase 2 knowledge test failed:', err);
  process.exit(1);
});
