// File: solusi/latihan-4/proxy.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { buatProxy } from './proxy.mjs';

async function jalankan(t, server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return server.address().port;
}

const PORT_MATI = 1;

test('GET dialihkan ke backend yang hidup', async (t) => {
  const hidup = await jalankan(t, http.createServer((req, res) => res.end('ok')));
  const port = await jalankan(t, buatProxy([PORT_MATI, hidup]));

  for (let i = 0; i < 4; i++) {
    const res = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(await res.text(), 'ok');
  }
});

test('POST tidak diulang ke backend lain', async (t) => {
  let diterima = 0;
  const hidup = await jalankan(t, http.createServer((req, res) => {
    diterima++;
    res.end('ok');
  }));
  const port = await jalankan(t, buatProxy([PORT_MATI, hidup]));

  const res = await fetch(`http://127.0.0.1:${port}/`, { method: 'POST', body: 'x' });
  assert.equal(res.status, 502);
  assert.equal(diterima, 0);
});

test('semua backend mati menghasilkan 502', async (t) => {
  const port = await jalankan(t, buatProxy([PORT_MATI, PORT_MATI]));
  assert.equal((await fetch(`http://127.0.0.1:${port}/`)).status, 502);
});

test('backend yang menggantung dianggap gagal setelah batas waktu', async (t) => {
  const menggantung = await jalankan(t, http.createServer(() => {}));
  const hidup = await jalankan(t, http.createServer((req, res) => res.end('ok')));
  const port = await jalankan(t, buatProxy([menggantung, hidup], { batasWaktuMs: 100 }));

  assert.equal(await (await fetch(`http://127.0.0.1:${port}/`)).text(), 'ok');
});
