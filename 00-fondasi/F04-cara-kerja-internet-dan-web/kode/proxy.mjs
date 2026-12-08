// File: kode/proxy.mjs
// Reverse proxy sekaligus load balancer round-robin. Hanya untuk belajar.
import http from 'node:http';

export function buatBackend(nama) {
  return http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      dilayaniOleh: nama,
      path: req.url,
      host: req.headers.host,
      xForwardedFor: req.headers['x-forwarded-for'],
      xForwardedHost: req.headers['x-forwarded-host'],
    }) + '\n');
  });
}

export function buatProxy(portBackend) {
  let giliran = 0;

  return http.createServer((req, res) => {
    const port = portBackend[giliran];
    giliran = (giliran + 1) % portBackend.length;

    const keBackend = http.request({
      host: '127.0.0.1',
      port,
      method: req.method,
      path: req.url,
      headers: {
        ...req.headers,
        host: `127.0.0.1:${port}`,
        connection: 'close',
        // Proxy ini yang paling depan, jadi nilai kiriman client ditimpa.
        'x-forwarded-for': req.socket.remoteAddress,
        'x-forwarded-host': req.headers.host,
        'x-forwarded-proto': 'http',
      },
    }, (dariBackend) => {
      res.writeHead(dariBackend.statusCode, dariBackend.headers);
      // Backend putus di tengah response: putuskan juga client, jangan dibiarkan menunggu.
      dariBackend.on('error', () => res.destroy());
      dariBackend.pipe(res);
    });

    keBackend.on('error', () => {
      if (res.headersSent) return res.destroy();
      res.writeHead(502, { 'Content-Type': 'text/plain' });
      res.end('Bad Gateway: backend tidak bisa dihubungi\n');
    });

    req.pipe(keBackend);
  });
}

if (import.meta.main) {
  buatBackend('backend-A').listen(4001, '127.0.0.1');
  buatBackend('backend-B').listen(4002, '127.0.0.1');
  buatProxy([4001, 4002]).listen(8080, '127.0.0.1', () => {
    console.log('Proxy di http://localhost:8080 -> backend 4001 dan 4002');
  });
}
