// File: solusi/latihan-2/server.mjs
// Server contoh ditambah DELETE /jadwal/{id}.
import http from 'node:http';
import { createHash, randomUUID } from 'node:crypto';

const BATAS_BODY = 10_000; // byte

function kirimJson(res, status, data, headers = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...headers,
  });
  res.end(body);
}

async function bacaBody(req) {
  const potongan = [];
  let ukuran = 0;
  for await (const chunk of req) {
    ukuran += chunk.length;
    if (ukuran <= BATAS_BODY) potongan.push(chunk);
  }
  if (ukuran > BATAS_BODY) return null;
  return Buffer.concat(potongan).toString('utf8');
}

// Mengembalikan object dari body JSON, atau mengirim response error dan mengembalikan null.
async function bacaJson(req, res) {
  const tipe = req.headers['content-type'] ?? '';
  if (!tipe.startsWith('application/json')) {
    kirimJson(res, 415, { pesan: 'Kirim body dengan Content-Type: application/json' });
    return null;
  }
  const teks = await bacaBody(req);
  if (teks === null) {
    kirimJson(res, 413, { pesan: 'Body terlalu besar' });
    return null;
  }
  try {
    const data = JSON.parse(teks);
    if (data !== null && typeof data === 'object') return data;
  } catch {
    // jatuh ke response 400 di bawah
  }
  kirimJson(res, 400, { pesan: 'Body bukan JSON object yang valid' });
  return null;
}

function bacaCookie(req) {
  const hasil = new Map();
  for (const pasangan of (req.headers.cookie ?? '').split(';')) {
    const [nama, ...nilai] = pasangan.trim().split('=');
    if (nama) hasil.set(nama, nilai.join('='));
  }
  return hasil;
}

export function buatServer() {
  // Data disimpan di memory: hilang setiap kali server dimatikan.
  const jadwal = [{ id: 1, pelanggan: 'Budi Santoso', jam: '09:00' }];
  const sesi = new Map(); // id sesi -> nama pengguna
  let idBerikutnya = 2; // tidak boleh dihitung dari panjang array

  async function tangani(req, res) {
    const { pathname } = new URL(req.url, 'http://localhost');

    if (pathname === '/halo' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Halo dari server\n');
    }

    // Memantulkan apa yang diterima server, berguna untuk debugging.
    if (pathname === '/cermin') {
      return kirimJson(res, 200, {
        method: req.method,
        url: req.url,
        versiHttp: req.httpVersion,
        headers: req.headers,
      });
    }

    if (pathname === '/jadwal') {
      if (req.method === 'GET') return kirimJson(res, 200, jadwal);
      if (req.method === 'POST') {
        const data = await bacaJson(req, res);
        if (!data) return;
        if (typeof data.pelanggan !== 'string' || typeof data.jam !== 'string') {
          return kirimJson(res, 400, { pesan: 'Field pelanggan dan jam wajib berupa teks' });
        }
        const baru = { id: idBerikutnya++, pelanggan: data.pelanggan, jam: data.jam };
        jadwal.push(baru);
        return kirimJson(res, 201, baru, { Location: `/jadwal/${baru.id}` });
      }
      return kirimJson(res, 405, { pesan: 'Method tidak didukung' }, { Allow: 'GET, POST' });
    }

    const cocok = pathname.match(/^\/jadwal\/(\d+)$/);
    if (cocok) {
      const posisi = jadwal.findIndex((j) => j.id === Number(cocok[1]));
      if (req.method !== 'GET' && req.method !== 'DELETE') {
        return kirimJson(res, 405, { pesan: 'Method tidak didukung' }, { Allow: 'GET, DELETE' });
      }
      if (posisi === -1) return kirimJson(res, 404, { pesan: 'Jadwal tidak ditemukan' });
      if (req.method === 'GET') return kirimJson(res, 200, jadwal[posisi]);
      jadwal.splice(posisi, 1);
      res.writeHead(204); // berhasil, tanpa body
      return res.end();
    }

    // Login tiruan tanpa password, hanya untuk memperlihatkan cara kerja cookie.
    if (pathname === '/masuk' && req.method === 'POST') {
      const data = await bacaJson(req, res);
      if (!data) return;
      if (typeof data.nama !== 'string' || data.nama === '') {
        return kirimJson(res, 400, { pesan: 'Field nama wajib diisi' });
      }
      const id = randomUUID();
      sesi.set(id, data.nama);
      return kirimJson(res, 200, { pesan: 'Berhasil masuk' }, {
        'Set-Cookie': `sesi=${id}; Path=/; Max-Age=3600; HttpOnly; SameSite=Lax`,
      });
    }

    if (pathname === '/profil' && req.method === 'GET') {
      const nama = sesi.get(bacaCookie(req).get('sesi'));
      if (!nama) return kirimJson(res, 401, { pesan: 'Belum masuk' });
      return kirimJson(res, 200, { nama }, { 'Cache-Control': 'no-store' });
    }

    // Contoh response yang boleh di-cache dan divalidasi ulang dengan ETag.
    if (pathname === '/katalog' && req.method === 'GET') {
      const body = JSON.stringify([{ kode: 'LYN-01', nama: 'Konsultasi' }]);
      const etag = `"${createHash('sha256').update(body).digest('hex').slice(0, 16)}"`;
      const headers = { 'Cache-Control': 'public, max-age=60', ETag: etag };
      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304, headers);
        return res.end();
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
      return res.end(body);
    }

    return kirimJson(res, 404, { pesan: 'Tidak ditemukan' });
  }

  return http.createServer((req, res) => {
    tangani(req, res).catch((error) => {
      console.error(error);
      if (!res.headersSent) kirimJson(res, 500, { pesan: 'Terjadi kesalahan di server' });
      else res.destroy();
    });
  });
}

if (import.meta.main) {
  const port = Number(process.env.PORT ?? 3000);
  buatServer().listen(port, '127.0.0.1', () => {
    console.log(`Server HTTP berjalan di http://localhost:${port}`);
  });
}
