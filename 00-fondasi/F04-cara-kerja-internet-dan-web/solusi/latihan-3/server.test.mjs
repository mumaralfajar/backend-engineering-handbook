// File: solusi/latihan-3/server.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { buatServer } from './server.mjs';

test('setelah keluar, cookie lama ditolak', async (t) => {
  const server = buatServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const asal = `http://127.0.0.1:${server.address().port}`;

  const masuk = await fetch(`${asal}/masuk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nama: 'Budi' }),
  });
  const headers = { Cookie: masuk.headers.get('set-cookie').split(';')[0] };
  assert.equal((await fetch(`${asal}/profil`, { headers })).status, 200);

  const keluar = await fetch(`${asal}/keluar`, { method: 'POST', headers });
  assert.equal(keluar.status, 204);
  assert.match(keluar.headers.get('set-cookie'), /Max-Age=0/);

  // Meniru orang yang sudah menyalin cookie sebelum logout.
  assert.equal((await fetch(`${asal}/profil`, { headers })).status, 401);
});
