// File: kode/server-https.mjs
// Server HTTPS yang melayani HTTP/2 dan HTTP/1.1 di satu port.
import http2 from 'node:http2';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as tunggu } from 'node:timers/promises';

export function buatServerHttps(folderSertifikat) {
  const opsi = {
    key: readFileSync(join(folderSertifikat, 'server.key')),
    cert: readFileSync(join(folderSertifikat, 'server.crt')),
    allowHTTP1: true, // client yang tidak mendukung HTTP/2 tetap dilayani
  };

  return http2.createSecureServer(opsi, async (req, res) => {
    if (req.url === '/lambat') await tunggu(500); // meniru query yang lambat
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ path: req.url, versiHttp: req.httpVersion }) + '\n');
  });
}

if (import.meta.main) {
  const server = buatServerHttps(join(import.meta.dirname, '.sertifikat'));
  server.listen(8443, '127.0.0.1', () => {
    console.log('Server HTTPS berjalan di https://localhost:8443');
  });
}
