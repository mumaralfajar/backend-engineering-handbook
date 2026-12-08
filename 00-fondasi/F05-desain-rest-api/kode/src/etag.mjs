// File: src/etag.mjs
import { createHash } from 'node:crypto';

// ETag diturunkan dari isi representasi: isi berubah, ETag ikut berubah.
export function etagOf(representation) {
  const hash = createHash('sha256').update(JSON.stringify(representation)).digest('base64url');
  return `"${hash.slice(0, 16)}"`;
}

const parseList = (header) => header.split(',').map((item) => item.trim());

// If-None-Match memakai weak comparison: awalan W/ diabaikan.
export function matchesIfNoneMatch(header, etag) {
  if (header === undefined) return false;
  return parseList(header).some((item) => item === '*' || item.replace(/^W\//, '') === etag);
}

// If-Match memakai strong comparison: weak ETag (W/"...") tidak pernah cocok.
export function matchesIfMatch(header, etag) {
  return parseList(header).some((item) => item === '*' || item === etag);
}
