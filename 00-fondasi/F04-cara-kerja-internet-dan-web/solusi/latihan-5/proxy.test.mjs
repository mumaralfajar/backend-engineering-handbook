// File: solusi/latihan-5/proxy.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { buatProxyCache } from './proxy.mjs';

async function jalankan(t, server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return server.address().port;
}

// Origin tiruan: setiap response membawa nomor urut agar HIT dan MISS terlihat.
async function siapkan(t, headersAsal) {
  let hitungan = 0;
  const waktu = { sekarang: 0 };
  const asal = await jalankan(t, http.createServer((req, res) => {
    res.writeHead(200, headersAsal);
    res.end(String(++hitungan));
  }));
  const port = await jalankan(t, buatProxyCache(asal, { sekarang: () => waktu.sekarang }));

  const ambil = async (headers = {}) => {
    const res = await fetch(`http://127.0.0.1:${port}/katalog`, { headers });
    return [res.headers.get('x-cache'), await res.text()];
  };
  return { ambil, waktu };
}

test('response public di-cache sampai max-age habis', async (t) => {
  const { ambil, waktu } = await siapkan(t, { 'Cache-Control': 'public, max-age=10' });
  assert.deepEqual(await ambil(), ['MISS', '1']);
  waktu.sekarang = 9_000;
  assert.deepEqual(await ambil(), ['HIT', '1']);
  waktu.sekarang = 10_000;
  assert.deepEqual(await ambil(), ['MISS', '2']);
});

test('response private tidak di-cache', async (t) => {
  const { ambil } = await siapkan(t, { 'Cache-Control': 'private, max-age=60' });
  assert.deepEqual(await ambil(), ['MISS', '1']);
  assert.deepEqual(await ambil(), ['MISS', '2']);
});

test('response dengan Set-Cookie tidak di-cache', async (t) => {
  const { ambil } = await siapkan(t, {
    'Cache-Control': 'public, max-age=60',
    'Set-Cookie': 'sesi=contoh',
  });
  await ambil();
  assert.deepEqual(await ambil(), ['MISS', '2']);
});

test('request ber-cookie melewati cache', async (t) => {
  const { ambil } = await siapkan(t, { 'Cache-Control': 'public, max-age=60' });
  await ambil();
  assert.deepEqual(await ambil({ Cookie: 'sesi=milik-orang-lain' }), ['BYPASS', '2']);
});
