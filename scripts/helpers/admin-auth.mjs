import assert from 'node:assert/strict';

export const TEST_ADMIN_EMAIL = 'admin@jd-ai.local';
export const TEST_ADMIN_PASSWORD = 'jd-admin-local-change-me';

export async function loginTestAdmin(
  baseUrl,
  email = TEST_ADMIN_EMAIL,
  password = TEST_ADMIN_PASSWORD
) {
  const res = await fetch(`${baseUrl}/api/admin/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Admin test login failed at ${baseUrl}`);
  const data = await res.json();
  return {
    token: data.sessionToken,
    headers: { Authorization: `Bearer ${data.sessionToken}` },
  };
}
