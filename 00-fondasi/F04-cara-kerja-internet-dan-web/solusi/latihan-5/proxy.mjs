// File: solusi/latihan-5/proxy.mjs
// "CDN mini": reverse proxy yang menyimpan response di memory.
import http from 'node:http';

// Berapa detik response boleh disimpan di shared cache. 0 berarti jangan simpan.
export function umurCache(status, headers) {
  const aturan = (headers['cache-control'] ?? '').toLowerCase().split(',').map((s) => s.trim());
  if (status !== 200 || headers['set-cookie'] || headers.vary) return 0;
  if (!aturan.includes('public')) return 0;
  if (['private', 'no-store', 'no-cache'].some((a) => aturan.includes(a))) return 0;
  const maxAge = aturan.find((a) => a.startsWith('max-age='));
  return maxAge ? Number(maxAge.slice('max-age='.length)) || 0 : 0;
}

export function buatProxyCache(portAsal, { sekarang = Date.now } = {}) {
  const simpanan = new Map(); // kunci -> { headers, body, disimpan, umur }

  return http.createServer((req, res) => {
    const bisaPakaiCache =
      req.method === 'GET' && !req.headers.cookie && !req.headers.authorization;
    const kunci = `${req.headers.host}${req.url}`;

    const ada = bisaPakaiCache ? simpanan.get(kunci) : undefined;
    if (ada) {
      const usia = Math.floor((sekarang() - ada.disimpan) / 1000);
      if (usia < ada.umur) {
        res.writeHead(200, { ...ada.headers, age: String(usia), 'x-cache': 'HIT' });
        return res.end(ada.body);
      }
      simpanan.delete(kunci); // sudah basi
    }

    const keAsal = http.request({
      host: '127.0.0.1',
      port: portAsal,
      method: req.method,
      path: req.url,
      headers: { ...req.headers, connection: 'close' },
    }, (dariAsal) => {
      const potongan = [];
      dariAsal.on('error', () => res.destroy()); // putus di tengah response, jangan disimpan
      dariAsal.on('data', (chunk) => potongan.push(chunk));
      dariAsal.on('end', () => {
        const body = Buffer.concat(potongan);
        const headers = { ...dariAsal.headers };
        delete headers.connection;
        delete headers['transfer-encoding'];

        const umur = bisaPakaiCache ? umurCache(dariAsal.statusCode, headers) : 0;
        if (umur > 0) simpanan.set(kunci, { headers, body, umur, disimpan: sekarang() });

        res.writeHead(dariAsal.statusCode, {
          ...headers,
          'x-cache': bisaPakaiCache ? 'MISS' : 'BYPASS',
        });
        res.end(body);
      });
    });

    keAsal.on('error', () => {
      res.writeHead(502, { 'Content-Type': 'text/plain' });
      res.end('Bad Gateway\n');
    });
    req.pipe(keAsal);
  });
}

if (import.meta.main) {
  let hitungan = 0;
  http.createServer((req, res) => {
    res.writeHead(200, { 'Cache-Control': 'public, max-age=10' });
    res.end(`response asal ke-${++hitungan}\n`);
  }).listen(4001, '127.0.0.1');
  buatProxyCache(4001).listen(8080, '127.0.0.1', () => {
    console.log('Proxy cache di http://localhost:8080');
  });
}
