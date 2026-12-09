// File: antrerapi-data/prisma/compare/generate.mjs
// Membuat dua client pembanding untuk test: relationJoins (preview) dan many-to-many implicit.
// Preview feature tidak ditaruh sebagai generator kedua di schema.prisma: di Prisma 7.10.1,
// preview feature dari blok generator kedua ikut berlaku untuk client utama.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const compareDir = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(compareDir, '..', '..');

const schema = readFileSync(path.join(compareDir, '..', 'schema.prisma'), 'utf8');
const joins = schema
  .replace('"../src/generated/prisma"', '"../../src/generated/joins"')
  .replace('["typedSql"]', '["relationJoins"]');
if (!joins.includes('["relationJoins"]') || !joins.includes('generated/joins')) {
  throw new Error('Blok generator di schema.prisma berubah; sesuaikan generate.mjs.');
}
writeFileSync(path.join(compareDir, 'relation-joins.generated.prisma'), joins);

const prismaBin = path.join(appRoot, 'node_modules', 'prisma', 'build', 'index.js');
for (const file of ['relation-joins.generated.prisma', 'implicit.prisma']) {
  execFileSync(process.execPath, [prismaBin, 'generate', '--schema', path.join(compareDir, file)], {
    cwd: appRoot,
    stdio: 'inherit',
  });
}
