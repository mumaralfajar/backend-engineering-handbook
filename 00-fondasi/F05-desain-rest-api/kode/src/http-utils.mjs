// File: src/http-utils.mjs
import { ProblemError } from './problem.mjs';

const MAX_BODY_BYTES = 16 * 1024;

export function sendJson(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  res.end(JSON.stringify(body));
}

export function sendEmpty(res, status, headers = {}) {
  res.writeHead(status, headers);
  res.end();
}

// Mengembalikan teks mentah (untuk fingerprint idempotency) dan hasil parse-nya.
export async function readJson(req, acceptedTypes = ['application/json']) {
  const mediaType = (req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
  if (!acceptedTypes.includes(mediaType)) {
    throw new ProblemError(415, 'unsupported-media-type', 'Content-Type tidak didukung',
      `Kirim body dengan Content-Type ${acceptedTypes.join(' atau ')}.`);
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    // Kelebihan data dibuang, bukan disimpan. Keluar dari loop di tengah jalan akan menghancurkan
    // stream, sehingga client bisa menerima connection reset alih-alih 413.
    if (size <= MAX_BODY_BYTES) chunks.push(chunk);
  }
  if (size > MAX_BODY_BYTES) {
    throw new ProblemError(413, 'content-too-large', 'Body terlalu besar',
      `Ukuran body maksimum ${MAX_BODY_BYTES} byte.`);
  }
  const raw = Buffer.concat(chunks).toString('utf8');

  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new ProblemError(400, 'invalid-json', 'JSON tidak valid',
      'Body tidak bisa di-parse sebagai JSON.');
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new ProblemError(400, 'invalid-json', 'JSON tidak valid', 'Body harus berupa object JSON.');
  }
  return { raw, value };
}
