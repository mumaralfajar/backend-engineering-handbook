// File: kode/test/server-https.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import http2 from 'node:http2';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buatSertifikat } from '../buat-sertifikat.mjs';
import { buatServerHttps } from '../server-https.mjs';

test('server HTTPS melayani HTTP/2 dengan sertifikat dari CA lokal', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'f04-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  buatSertifikat(folder);
  assert.equal(existsSync(join(folder, 'ca.key')), false);

  const server = buatServerHttps(folder);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());

  const sesi = http2.connect(`https://localhost:${server.address().port}`, {
    ca: readFileSync(join(folder, 'ca.crt')),
  });
  await once(sesi, 'connect');
  const stream = sesi.request({ ':path': '/halo' });
  let body = '';
  stream.setEncoding('utf8').on('data', (chunk) => (body += chunk));
  await once(stream, 'end');
  sesi.close();

  assert.equal(sesi.alpnProtocol, 'h2');
  assert.equal(JSON.parse(body).versiHttp, '2.0');
});
