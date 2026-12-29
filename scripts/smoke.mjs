import assert from 'node:assert/strict';

const base = process.env.PINFRIENDS_URL || 'http://127.0.0.1:8080';
for (const path of ['/api/v1/health', '/actuator/health']) {
  const response = await fetch(base + path, { signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, 200, path);
  const body = await response.json();
  if (path.startsWith('/api/')) {
    assert.equal(body.code, 0);
    assert.equal(body.data.status, 'UP');
  } else {
    assert.equal(body.status, 'UP');
  }
  console.log(path, 'UP');
}
