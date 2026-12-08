// File: solusi/latihan-4/proxy.mjs
// Load balancer round-robin yang mencoba backend lain bila satu backend mati.
import http from 'node:http';

const BOLEH_DIULANG = new Set(['GET', 'HEAD']);

export function buatProxy(portBackend, { batasWaktuMs = 2000 } = {}) {
  let giliran = 0;

  return http.createServer((req, res) => {
    const awal = giliran;
    giliran = (giliran + 1) % portBackend.length;
    const bisaDiulang = BOLEH_DIULANG.has(req.method);

    function coba(percobaan) {
      const port = portBackend[(awal + percobaan) % portBackend.length];
      const keBackend = http.request({
        host: '127.0.0.1',
        port,
        method: req.method,
        path: req.url,
        headers: { ...req.headers, connection: 'close' },
        timeout: batasWaktuMs,
      }, (dariBackend) => {
        res.writeHead(dariBackend.statusCode, dariBackend.headers);
        dariBackend.on('error', () => res.destroy()); // putus di tengah response
        dariBackend.pipe(res);
      });

      keBackend.on('timeout', () => keBackend.destroy(new Error('timeout')));
      keBackend.on('error', () => {
        if (res.headersSent) return res.destroy();
        if (bisaDiulang && percobaan + 1 < portBackend.length) return coba(percobaan + 1);
        res.writeHead(502, { 'Content-Type': 'text/plain' });
        res.end('Bad Gateway\n');
      });

      if (bisaDiulang) keBackend.end();
      else req.pipe(keBackend);
    }

    coba(0);
  });
}

if (import.meta.main) {
  http.createServer((req, res) => res.end('hanya backend ini yang hidup\n'))
    .listen(4002, '127.0.0.1');
  // Sengaja tidak ada apa pun di port 4001.
  buatProxy([4001, 4002]).listen(8080, '127.0.0.1', () => {
    console.log('Proxy di http://localhost:8080 (backend 4001 mati, 4002 hidup)');
  });
}
