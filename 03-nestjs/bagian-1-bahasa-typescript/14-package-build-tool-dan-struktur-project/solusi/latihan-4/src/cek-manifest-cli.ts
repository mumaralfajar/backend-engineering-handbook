import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export interface HasilValidasiManifest {
  readonly ok: boolean;
  readonly ringkasan: string;
}

const SEMVER_REGEX = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

export function validasiManifestObjek(data: unknown): HasilValidasiManifest {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { ok: false, ringkasan: 'Manifest harus berupa objek JSON.' };
  }
  const obj = data as Record<string, unknown>;
  const nama = typeof obj.name === 'string' ? obj.name.trim() : '';
  const versi = typeof obj.version === 'string' ? obj.version.trim() : '';
  const tipe = obj.type;
  const scripts = obj.scripts;

  if (!nama) {
    return { ok: false, ringkasan: 'Field name wajib diisi.' };
  }
  if (!SEMVER_REGEX.test(versi)) {
    return { ok: false, ringkasan: `Versi semver tidak valid: ${versi || '(kosong)'}` };
  }
  if (tipe !== 'module') {
    return { ok: false, ringkasan: 'Field type harus bernilai "module".' };
  }
  if (typeof scripts !== 'object' || scripts === null || Array.isArray(scripts)) {
    return { ok: false, ringkasan: 'Field scripts wajib berupa objek.' };
  }
  return { ok: true, ringkasan: `MANIFEST_OK | ${nama}@${versi}` };
}

export async function main(argv: readonly string[]): Promise<number> {
  if (argv.length !== 1) {
    console.error('Pemakaian: cek-manifest-cli <path-package-json>');
    return 2;
  }

  try {
    const teks = await readFile(argv[0], 'utf8');
    const parsed: unknown = JSON.parse(teks);
    const hasil = validasiManifestObjek(parsed);
    if (!hasil.ok) {
      console.error(hasil.ringkasan);
      return 2;
    }
    console.log(hasil.ringkasan);
    return 0;
  } catch (err) {
    const pesan = err instanceof Error ? err.message : String(err);
    console.error(`Gagal membaca manifest: ${pesan}`);
    return 2;
  }
}

const apakahMain =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (apakahMain) {
  const code = await main(process.argv.slice(2));
  process.exit(code);
}
