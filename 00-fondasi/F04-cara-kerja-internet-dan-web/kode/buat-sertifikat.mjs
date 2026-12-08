// File: kode/buat-sertifikat.mjs
// Membuat CA lokal dan sertifikat server untuk localhost dengan openssl.
// Tidak memasang apa pun ke certificate store Windows.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

function cariOpenssl() {
  const programFiles = process.env.ProgramFiles ?? 'C:\\Program Files';
  const kandidat = [
    process.env.OPENSSL,
    join(programFiles, 'Git', 'usr', 'bin', 'openssl.exe'), // bawaan Git for Windows
    join(programFiles, 'Git', 'mingw64', 'bin', 'openssl.exe'),
  ];
  return kandidat.find((path) => path && existsSync(path)) ?? 'openssl';
}

const KONFIGURASI = `
[req]
distinguished_name = dn
prompt = no
[dn]
CN = placeholder
[ca]
basicConstraints = critical, CA:TRUE
keyUsage = critical, keyCertSign
subjectKeyIdentifier = hash
[server]
basicConstraints = critical, CA:FALSE
keyUsage = critical, digitalSignature
extendedKeyUsage = serverAuth
subjectAltName = DNS:localhost, IP:127.0.0.1
authorityKeyIdentifier = keyid
`;

export function buatSertifikat(folder) {
  mkdirSync(folder, { recursive: true });
  const file = (nama) => join(folder, nama);
  writeFileSync(file('openssl.cnf'), KONFIGURASI);

  const openssl = cariOpenssl();
  const dasar = [
    'req', '-x509', '-config', file('openssl.cnf'),
    '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '30',
  ];

  // 1. CA lokal: sertifikat yang menandatangani dirinya sendiri.
  execFileSync(openssl, [...dasar, '-subj', '/CN=CA Belajar F04', '-extensions', 'ca',
    '-keyout', file('ca.key'), '-out', file('ca.crt')], { stdio: 'pipe' });

  // 2. Sertifikat server untuk localhost, ditandatangani CA di atas.
  execFileSync(openssl, [...dasar, '-subj', '/CN=localhost', '-extensions', 'server',
    '-CA', file('ca.crt'), '-CAkey', file('ca.key'),
    '-keyout', file('server.key'), '-out', file('server.crt')], { stdio: 'pipe' });

  // Private key CA tidak dibutuhkan lagi, jadi tidak disimpan.
  rmSync(file('ca.key'));
  rmSync(file('openssl.cnf'));
}

if (import.meta.main) {
  const folder = join(import.meta.dirname, '.sertifikat');
  buatSertifikat(folder);
  console.log(`Sertifikat dibuat di ${folder}`);
}
