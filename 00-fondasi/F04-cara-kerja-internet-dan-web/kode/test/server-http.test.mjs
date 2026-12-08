// File: kode/test/server-http.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { buatServer } from '../server-http.mjs';
import { jalankan } from './bantu.mjs';

const json = (data) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(data),
});

test('POST /jadwal membalas 201 dengan Location', async (t) => {
  const asal = await jalankan(t, buatServer());
  const res = await fetch(`${asal}/jadwal`, json({ pelanggan: 'Siti Aminah', jam: '10:30' }));
  assert.equal(res.status, 201);
  assert.equal(res.headers.get('location'), '/jadwal/2');
});

test('body bukan JSON ditolak dengan 415 dan 400', async (t) => {
  const asal = await jalankan(t, buatServer());
  const tanpaTipe = await fetch(`${asal}/jadwal`, { method: 'POST', body: 'halo' });
  assert.equal(tanpaTipe.status, 415);
  const rusak = await fetch(`${asal}/jadwal`, { ...json({}), body: '{rusak' });
  assert.equal(rusak.status, 400);
});

test('method yang tidak didukung membalas 405 dengan Allow', async (t) => {
  const asal = await jalankan(t, buatServer());
  const res = await fetch(`${asal}/jadwal`, { method: 'PUT' });
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'GET, POST');
});

test('profil hanya bisa dibaca dengan cookie sesi', async (t) => {
  const asal = await jalankan(t, buatServer());
  assert.equal((await fetch(`${asal}/profil`)).status, 401);

  const masuk = await fetch(`${asal}/masuk`, json({ nama: 'Budi' }));
  const setCookie = masuk.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly/);

  const cookie = setCookie.split(';')[0];
  const profil = await fetch(`${asal}/profil`, { headers: { Cookie: cookie } });
  assert.deepEqual(await profil.json(), { nama: 'Budi' });
});

test('katalog membalas 304 bila ETag masih sama', async (t) => {
  const asal = await jalankan(t, buatServer());
  const pertama = await fetch(`${asal}/katalog`);
  const kedua = await fetch(`${asal}/katalog`, {
    headers: { 'If-None-Match': pertama.headers.get('etag') },
  });
  assert.equal(kedua.status, 304);
});
