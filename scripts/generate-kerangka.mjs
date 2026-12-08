#!/usr/bin/env node
// Membuat dan memperbarui kerangka materi dari scripts/silabus-data.mjs.
//
//   node scripts/generate-kerangka.mjs           # tulis/perbarui kerangka
//   node scripts/generate-kerangka.mjs --check   # hanya laporkan, tidak menulis apa pun
//
// Aturan penimpaan:
// - File berpenanda <!-- kerangka:stub --> adalah kerangka modul. Hanya dibuat bila belum ada,
//   dan boleh ditimpa selama penandanya masih ada. Begitu modul ditulis (penanda dihapus), file tidak disentuh lagi.
// - File berpenanda <!-- kerangka:generated --> (SILABUS.md, README per bagian) selalu dibuat ulang.
// - File tanpa penanda tidak pernah ditimpa.
//
// Status modul dideteksi dari isi file:
// - masih berpenanda stub        → Belum ditulis
// - mengandung <!-- status:draft --> → Draft
// - selain itu                   → Selesai

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tracks, bagian, fondasi, modules, capstoneMilestones, perbandingan, lampiran } from './silabus-data.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const STUB = '<!-- kerangka:stub -->';
const GENERATED = '<!-- kerangka:generated -->';
const DRAFT = '<!-- status:draft -->';
const CHECK = process.argv.includes('--check');

const pad = (n) => String(n).padStart(2, '0');
const abs = (p) => join(ROOT, p);
const rel = (from, to) => relative(dirname(abs(from)), abs(to)).split(sep).join('/');
const read = (p) => (existsSync(abs(p)) ? readFileSync(abs(p), 'utf8') : null);

function statusOf(p) {
  const c = read(p);
  if (c === null || c.startsWith(STUB)) return 'belum';
  if (c.includes(DRAFT)) return 'draft';
  return 'selesai';
}
const LABEL = { belum: 'Belum ditulis', draft: 'Draft', selesai: 'Selesai' };

const stats = { dibuat: 0, diperbarui: 0, tetap: 0, dilindungi: 0 };
const berubah = []; // path file yang dibuat/diperbarui (dicetak pada mode --check)
function write(p, content, marker) {
  const existing = read(p);
  if (existing !== null && !existing.startsWith(marker)) { stats.dilindungi++; return; }
  if (existing === content) { stats.tetap++; return; }
  if (!CHECK) {
    mkdirSync(dirname(abs(p)), { recursive: true });
    writeFileSync(abs(p), content, 'utf8');
  }
  existing === null ? stats.dibuat++ : stats.diperbarui++;
  berubah.push(`${existing === null ? 'dibuat' : 'diperbarui'}: ${p}`);
}

// ── Model data turunan ──────────────────────────────────────────────────
const bagianOf = (no) => bagian.find((b) => b.no === no);
const bagianDir = (t, b) => `${t.folder}/bagian-${b.no}-${b.slug(t)}`;

function trackModules(t) {
  return modules.map((m) => {
    const pt = m.perTrack?.[t.key];
    const b = bagianOf(m.bagian);
    const slug = pt?.slug ?? m.slug;
    const dir = `${bagianDir(t, b)}/${pad(m.no)}-${slug}`;
    return {
      no: m.no,
      label: `${pad(m.no)} · ${pt?.title ?? m.title}`,
      title: pt?.title ?? m.title,
      scope: pt?.scope ?? m.scope[t.key],
      jam: m.jam,
      bagian: b,
      path: `${dir}/README.md`,
    };
  });
}
const fondasiItems = fondasi.map((f) => ({ ...f, label: `${f.id} · ${f.title}`, path: `00-fondasi/${f.id}-${f.slug}/README.md` }));
const perbandinganItems = perbandingan.map((p) => ({ ...p, label: `${p.id} · ${p.title}`, path: `04-perbandingan/${p.id}-${p.slug}/README.md` }));
const lampiranItems = lampiran.map((l) => ({ ...l, path: `05-lampiran/${l.file}` }));
const capstonePath = (t) => `${t.folder}/${t.capstone.slug}/README.md`;
const sum = (xs) => xs.reduce((a, b) => a + b, 0);

// ── Potongan markdown ───────────────────────────────────────────────────
function nav(from, prev, next, middle) {
  const parts = [];
  if (prev) parts.push(`← [${prev.label}](${rel(from, prev.path)})`);
  for (const m of middle) parts.push(`[${m.label}](${rel(from, m.path)})`);
  if (next) parts.push(`[${next.label}](${rel(from, next.path)}) →`);
  return parts.join(' · ');
}

function stubBody(from, { heading, meta, fase, scope, prev, next, middle }) {
  const lines = [
    STUB,
    `# ${heading}`,
    '',
    `> ${meta} · **Status:** Belum ditulis (Fase ${fase})`,
    '',
    `Halaman ini masih kerangka. Isi lengkapnya ditulis pada Fase ${fase} mengikuti [template modul](${rel(from, '_template/README-modul.md')}) dan [panduan penulisan](${rel(from, 'PANDUAN-PENULISAN.md')}).`,
    '',
  ];
  if (scope?.length) {
    lines.push('## Cakupan yang direncanakan', '', ...scope.map((s) => `- ${s}`), '');
  }
  lines.push('---', '', nav(from, prev, next, middle), '');
  return lines.join('\n');
}

// ── 00 · Fondasi ────────────────────────────────────────────────────────
fondasiItems.forEach((f, i) => {
  write(f.path, stubBody(f.path, {
    heading: `${f.id} · ${f.title}`,
    meta: `**Bagian:** 00 · Fondasi bersama · **Estimasi:** ±${f.jam} jam`,
    fase: 1,
    scope: f.scope,
    prev: fondasiItems[i - 1],
    next: fondasiItems[i + 1],
    middle: [{ label: 'Fondasi', path: '00-fondasi/README.md' }, { label: 'Silabus', path: 'SILABUS.md' }],
  }), STUB);
});

write('00-fondasi/README.md', [
  GENERATED,
  '# 00 · Fondasi bersama',
  '',
  `> ${fondasiItems.length} modul · ±${sum(fondasiItems.map((f) => f.jam))} jam · Fase 1 · Dibuat otomatis oleh \`scripts/generate-kerangka.mjs\`.`,
  '',
  'Konsep lintas bahasa yang dipakai di ketiga track: cara kerja komputer, terminal, Git, web, REST, SQL, NoSQL, Docker, keamanan, dan peta arsitektur backend. Kerjakan bagian ini sebelum memulai track mana pun.',
  '',
  '| # | Modul | Estimasi | Status |',
  '|---|---|---|---|',
  ...fondasiItems.map((f) => `| ${f.id} | [${f.title}](${rel('00-fondasi/README.md', f.path)}) | ${f.jam} jam | ${LABEL[statusOf(f.path)]} |`),
  '',
  `← [Silabus](../SILABUS.md) · [README](../README.md)`,
  '',
].join('\n'), GENERATED);

// ── Track ───────────────────────────────────────────────────────────────
for (const t of tracks) {
  const mods = trackModules(t);

  mods.forEach((m, i) => {
    const bagianReadme = `${bagianDir(t, m.bagian)}/README.md`;
    write(m.path, stubBody(m.path, {
      heading: `Modul ${m.label}`,
      meta: `**Track:** ${t.name} (${t.lang}) · **Bagian ${m.bagian.roman}:** ${m.bagian.title(t)} · **Estimasi:** ±${m.jam} jam`,
      fase: m.bagian.fase,
      scope: m.scope,
      prev: mods[i - 1],
      next: mods[i + 1],
      middle: [{ label: `Bagian ${m.bagian.roman}`, path: bagianReadme }, { label: 'Silabus', path: 'SILABUS.md' }],
    }), STUB);
  });

  for (const b of bagian) {
    const p = `${bagianDir(t, b)}/README.md`;
    const items = mods.filter((m) => m.bagian.no === b.no);
    write(p, [
      GENERATED,
      `# Bagian ${b.roman} · ${b.title(t)}`,
      '',
      `> Track ${t.name} · ${items.length} modul · ±${sum(items.map((m) => m.jam))} jam · Fase ${b.fase} · Dibuat otomatis oleh \`scripts/generate-kerangka.mjs\`.`,
      '',
      b.deskripsi,
      '',
      '| # | Modul | Estimasi | Status |',
      '|---|---|---|---|',
      ...items.map((m) => `| ${pad(m.no)} | [${m.title}](${rel(p, m.path)}) | ${m.jam} jam | ${LABEL[statusOf(m.path)]} |`),
      '',
      `← [Track ${t.name}](${rel(p, `${t.folder}/README.md`)}) · [Silabus](${rel(p, 'SILABUS.md')})`,
      '',
    ].join('\n'), GENERATED);
  }

  // Kerangka README track dan capstone; keduanya ditulis lengkap di Fase 0 dan setelah itu tidak disentuh.
  write(`${t.folder}/README.md`, [
    STUB,
    `# Track ${t.name} (${t.lang})`,
    '',
    `> **Profil industri:** ${t.industri} · **Capstone:** ${t.capstone.title}`,
    '',
    ...bagian.map((b) => `- [Bagian ${b.roman} · ${b.title(t)}](${rel(`${t.folder}/README.md`, `${bagianDir(t, b)}/README.md`)})`),
    `- [Capstone · ${t.capstone.title}](${rel(`${t.folder}/README.md`, capstonePath(t))})`,
    '',
  ].join('\n'), STUB);

  write(capstonePath(t), [
    STUB,
    `# Capstone · ${t.capstone.title}`,
    '',
    `> Track ${t.name} · Dibangun bertahap dalam ${capstoneMilestones.length} milestone`,
    '',
    '| Milestone | Setelah | Isi |',
    '|---|---|---|',
    ...capstoneMilestones.map((m) => `| ${m.id} | Bagian ${m.setelahLabel ?? bagianOf(m.setelah).roman} | ${m.title} |`),
    '',
  ].join('\n'), STUB);
}

// ── 04 · Perbandingan ───────────────────────────────────────────────────
perbandinganItems.forEach((p, i) => {
  write(p.path, stubBody(p.path, {
    heading: `${p.id} · ${p.title}`,
    meta: `**Bagian:** 04 · Perbandingan · **Estimasi:** ±${p.jam} jam`,
    fase: 8,
    scope: null,
    prev: perbandinganItems[i - 1],
    next: perbandinganItems[i + 1],
    middle: [{ label: 'Perbandingan', path: '04-perbandingan/README.md' }, { label: 'Silabus', path: 'SILABUS.md' }],
  }), STUB);
});

write('04-perbandingan/README.md', [
  GENERATED,
  '# 04 · Perbandingan lintas framework',
  '',
  `> ${perbandinganItems.length} modul · ±${sum(perbandinganItems.map((p) => p.jam))} jam · Fase 8 · Dibuat otomatis oleh \`scripts/generate-kerangka.mjs\`.`,
  '',
  'Membandingkan konsep yang sama di ASP.NET Core, Spring Boot, dan NestJS. Paling bermanfaat setelah Anda menyelesaikan minimal Bagian II di dua track.',
  '',
  '| # | Modul | Estimasi | Status |',
  '|---|---|---|---|',
  ...perbandinganItems.map((p) => `| ${p.id} | [${p.title}](${rel('04-perbandingan/README.md', p.path)}) | ${p.jam} jam | ${LABEL[statusOf(p.path)]} |`),
  '',
  `← [Silabus](../SILABUS.md) · [README](../README.md)`,
  '',
].join('\n'), GENERATED);

// ── 05 · Lampiran ───────────────────────────────────────────────────────
for (const l of lampiranItems) {
  write(l.path, [
    STUB,
    `# ${l.title}`,
    '',
    `> **Status:** Belum ditulis (Fase ${l.fase})`,
    '',
    `← [Lampiran](README.md) · [Silabus](../SILABUS.md)`,
    '',
  ].join('\n'), STUB);
}

write('05-lampiran/README.md', [
  GENERATED,
  '# 05 · Lampiran',
  '',
  '> Dibuat otomatis oleh `scripts/generate-kerangka.mjs`.',
  '',
  '| Lampiran | Status |',
  '|---|---|',
  ...lampiranItems.map((l) => `| [${l.title}](${l.file}) | ${LABEL[statusOf(l.path)]} |`),
  '',
  `← [Silabus](../SILABUS.md) · [README](../README.md)`,
  '',
].join('\n'), GENERATED);

// ── SILABUS.md ──────────────────────────────────────────────────────────
function silabus() {
  const P = 'SILABUS.md';
  const allTrackMods = tracks.flatMap((t) => trackModules(t).map((m) => ({ ...m, t })));
  const units = [
    ...fondasiItems.map((f) => f.path),
    ...allTrackMods.map((m) => m.path),
    ...tracks.map(capstonePath),
    ...perbandinganItems.map((p) => p.path),
    ...lampiranItems.map((l) => l.path),
  ];
  const count = (paths) => {
    const c = { selesai: 0, draft: 0, belum: 0 };
    for (const p of paths) c[statusOf(p)]++;
    return c;
  };
  const row = (name, paths) => {
    const c = count(paths);
    return `| ${name} | ${paths.length} | ${c.selesai} | ${c.draft} | ${c.belum} |`;
  };
  const fondasiJam = sum(fondasiItems.map((f) => f.jam));
  const capJam = sum(capstoneMilestones.map((m) => m.jam));
  const item = (from, label, path, jam) => `- **[${label}](${rel(from, path)})** · ${jam} jam · ${LABEL[statusOf(path)]}`;

  const out = [
    GENERATED,
    '# Silabus',
    '',
    '> Dibuat otomatis oleh `scripts/generate-kerangka.mjs` dari `scripts/silabus-data.mjs`. Jangan edit file ini secara manual: ubah datanya, lalu jalankan `node scripts/generate-kerangka.mjs`.',
    '',
    '## Progres',
    '',
    '| Bagian | Unit | Selesai | Draft | Belum ditulis |',
    '|---|---|---|---|---|',
    row('00 · Fondasi bersama', fondasiItems.map((f) => f.path)),
    ...tracks.map((t) => row(`${t.folder.slice(0, 2)} · Track ${t.name}`, [...trackModules(t).map((m) => m.path), capstonePath(t)])),
    row('04 · Perbandingan', perbandinganItems.map((p) => p.path)),
    row('05 · Lampiran', lampiranItems.map((l) => l.path)),
    row('**Total**', units),
    '',
    '## Estimasi waktu belajar (jam)',
    '',
    `| | ${tracks.map((t) => t.name).join(' | ')} |`,
    `|---|${tracks.map(() => '---').join('|')}|`,
    `| 00 · Fondasi bersama (sekali untuk semua track) | ${tracks.map(() => fondasiJam).join(' | ')} |`,
    ...bagian.map((b) => `| Bagian ${b.roman} · ${b.title({ lang: 'bahasa', langSlug: '' }).replace(' (bahasa)', '')} | ${tracks.map((t) => sum(trackModules(t).filter((m) => m.bagian.no === b.no).map((m) => m.jam))).join(' | ')} |`),
    `| Capstone | ${tracks.map(() => capJam).join(' | ')} |`,
    `| **Total satu track (termasuk fondasi)** | ${tracks.map((t) => `**${fondasiJam + sum(trackModules(t).map((m) => m.jam)) + capJam}**`).join(' | ')} |`,
    '',
    `Estimasi ini untuk membaca, mengetik ulang contoh, dan mengerjakan latihan. Modul perbandingan menambah ±${sum(perbandinganItems.map((p) => p.jam))} jam.`,
    '',
    '---',
    '',
    '## 00 · Fondasi bersama · Fase 1',
    '',
  ];
  for (const f of fondasiItems) {
    out.push(item(P, `${f.id} · ${f.title}`, f.path, f.jam), `  - ${f.scope.join(' · ')}`);
  }
  out.push('');

  for (const t of tracks) {
    const mods = trackModules(t);
    out.push('---', '', `## ${t.folder.slice(0, 2)} · Track [${t.name}](${rel(P, `${t.folder}/README.md`)}) (${t.lang})`, '');
    out.push(`**Profil industri:** ${t.industri} · **Capstone:** [${t.capstone.title}](${rel(P, capstonePath(t))})`, '');
    for (const b of bagian) {
      const items = mods.filter((m) => m.bagian.no === b.no);
      out.push(`### Bagian ${b.roman} · [${b.title(t)}](${rel(P, `${bagianDir(t, b)}/README.md`)}) · Fase ${b.fase} · ±${sum(items.map((m) => m.jam))} jam`, '');
      for (const m of items) out.push(item(P, m.label, m.path, m.jam), `  - ${m.scope.join(' · ')}`);
      out.push('');
    }
    out.push(`### Capstone · [${t.capstone.title}](${rel(P, capstonePath(t))}) · ${LABEL[statusOf(capstonePath(t))]}`, '');
    out.push('| Milestone | Dikerjakan setelah | Fase | Estimasi | Isi |', '|---|---|---|---|---|');
    for (const m of capstoneMilestones) out.push(`| ${m.id} | Bagian ${m.setelahLabel ?? bagianOf(m.setelah).roman} | ${m.fase} | ${m.jam} jam | ${m.title} |`);
    out.push('');
  }

  out.push('---', '', '## 04 · [Perbandingan](04-perbandingan/README.md) · Fase 8', '');
  for (const p of perbandinganItems) out.push(item(P, `${p.id} · ${p.title}`, p.path, p.jam));
  out.push('', '## 05 · [Lampiran](05-lampiran/README.md)', '');
  for (const l of lampiranItems) out.push(`- **[${l.title}](${l.path})** · Fase ${l.fase} · ${LABEL[statusOf(l.path)]}`);
  out.push('');
  return out.join('\n');
}
// SILABUS ditulis paling akhir agar status yang dihitung mencerminkan file yang baru dibuat.
write('SILABUS.md', silabus(), GENERATED);

console.log(`${CHECK ? '[check] ' : ''}dibuat: ${stats.dibuat}, diperbarui: ${stats.diperbarui}, tidak berubah: ${stats.tetap}, dilindungi (sudah ditulis): ${stats.dilindungi}`);
if (CHECK && berubah.length > 0) {
  for (const b of berubah) console.log(`  ${b}`);
  console.log('[check] Ada file usang. Jalankan: node scripts/generate-kerangka.mjs');
  process.exitCode = 1;
}
