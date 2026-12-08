import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validasiManifestObjek } from '../src/cek-manifest-cli.ts';

describe('Latihan 4 · validasi package.json', () => {
  it('menerima manifest ESM dengan semver lengkap', () => {
    const res = validasiManifestObjek({
      name: '@rekaan/uji',
      version: '1.2.3',
      type: 'module',
      scripts: { test: 'node --test' },
    });
    assert.equal(res.ok, true);
    assert.equal(res.ringkasan, 'MANIFEST_OK | @rekaan/uji@1.2.3');
  });

  it('menolak versi non-semver atau tanpa type module', () => {
    const res = validasiManifestObjek({
      name: 'buruk',
      version: 'v1',
      type: 'commonjs',
      scripts: {},
    });
    assert.equal(res.ok, false);
  });
});
