// File: solusi/latihan-1/rute.test.mjs
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { rute } from './rute.mjs';

const KATA_KERJA = /^(get|create|update|delete|add|remove|fetch)/;
const segmenTetap = (path) => path.split('/').filter((s) => s !== '' && !s.startsWith('{'));

it('ketujuh endpoint lama sudah dijawab', () => {
  assert.equal(new Set(rute.map((r) => r.lama)).size, 7);
});

it('URI memakai versi, huruf kecil, tanpa kata kerja, tanpa query string', () => {
  for (const { path } of rute) {
    assert.match(path, /^\/v1\//, path);
    for (const segmen of segmenTetap(path).slice(1)) {
      assert.match(segmen, /^[a-z]+(-[a-z]+)*$/, path);
      assert.doesNotMatch(segmen, KATA_KERJA, path);
      assert.ok(segmen.endsWith('s'), `collection harus jamak: ${path}`);
    }
  }
});

it('GET tidak pernah dipakai untuk mengubah data', () => {
  for (const { lama, method } of rute) {
    if (/create|update|delete|return/i.test(lama)) assert.notEqual(method, 'GET', lama);
  }
});

it('status sukses cocok dengan method', () => {
  const boleh = { GET: [200], POST: [201, 202], PUT: [200, 204], PATCH: [200, 204], DELETE: [204] };
  for (const { lama, method, sukses } of rute) {
    assert.ok(boleh[method].includes(sukses), lama);
  }
});

it('tidak ada dua endpoint dengan method dan path yang sama', () => {
  assert.equal(new Set(rute.map((r) => `${r.method} ${r.path}`)).size, rute.length);
});
