// File: solusi/latihan-2/server.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { buatServer } from './server.mjs';

async function jalankan(t) {
  const server = buatServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://127.0.0.1:${server.address().port}`;
}

test('DELETE membalas 204, lalu 404 untuk resource yang sama', async (t) => {
  const asal = await jalankan(t);
  assert.equal((await fetch(`${asal}/jadwal/1`, { method: 'DELETE' })).status, 204);
  assert.equal((await fetch(`${asal}/jadwal/1`)).status, 404);
  assert.equal((await fetch(`${asal}/jadwal/1`, { method: 'DELETE' })).status, 404);
});

test('id tidak dipakai ulang setelah ada yang dihapus', async (t) => {
  const asal = await jalankan(t);
  const tambah = () => fetch(`${asal}/jadwal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pelanggan: 'Rina', jam: '13:00' }),
  }).then((res) => res.json());

  assert.equal((await tambah()).id, 2);
  await fetch(`${asal}/jadwal/1`, { method: 'DELETE' });
  assert.equal((await tambah()).id, 3);
});
