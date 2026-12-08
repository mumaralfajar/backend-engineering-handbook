// File: kode/bandingkan-versi.mjs
// Mengirim 3 request lambat lewat SATU koneksi: HTTP/1.1 lalu HTTP/2.
// Jalankan server-https.mjs lebih dulu.
import http2 from 'node:http2';
import https from 'node:https';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ca = readFileSync(join(import.meta.dirname, '.sertifikat', 'ca.crt'));
const asal = 'https://localhost:8443';

function ambilHttp1(agent) {
  return new Promise((resolve, reject) => {
    https.get(`${asal}/lambat`, { agent, ca }, (res) => {
      res.resume();
      res.on('end', resolve);
    }).on('error', reject);
  });
}

async function ambilHttp2(sesi) {
  const stream = sesi.request({ ':path': '/lambat' });
  stream.resume();
  await once(stream, 'end');
}

async function ukur(label, jalankan) {
  const mulai = performance.now();
  await Promise.all([jalankan(), jalankan(), jalankan()]);
  console.log(`${label}: ${Math.round(performance.now() - mulai)} ms`);
}

const agent = new https.Agent({ keepAlive: true, maxSockets: 1 });
await ukur('HTTP/1.1, 1 koneksi', () => ambilHttp1(agent));
agent.destroy();

const sesi = http2.connect(asal, { ca });
await once(sesi, 'connect');
console.log(`Hasil ALPN: ${sesi.alpnProtocol}, TLS: ${sesi.socket.getProtocol()}`);
await ukur('HTTP/2,   1 koneksi', () => ambilHttp2(sesi));
sesi.close();
