#!/usr/bin/env node
// Local zero-CI outdated dependency checker for backend-learning (backend-engineering-handbook).
// Usage:
//   node scripts/check-outdated-versions.mjs
//   node scripts/check-outdated-versions.mjs --track=aspnet|spring|nestjs|all
//   node scripts/check-outdated-versions.mjs --json
//   node scripts/check-outdated-versions.mjs --fail-on=major|minor|patch

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CONCURRENCY = 6;
const TIMEOUT_MS = 10_000;

const args = process.argv.slice(2);
const trackArg = args.find((a) => a.startsWith("--track="))?.split("=")[1] ?? "all";
const failOn = args.find((a) => a.startsWith("--fail-on="))?.split("=")[1] ?? "";
const asJson = args.includes("--json");

function parseSemver(v) {
  const cleaned = String(v).trim().replace(/^[~^>=<\s]+/, "");
  const m = cleaned.match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function compareSemver(a, b) {
  const pa = parseSemver(a) ?? [0, 0, 0];
  const pb = parseSemver(b) ?? [0, 0, 0];
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

function classify(current, latest) {
  const c = parseSemver(current);
  const l = parseSemver(latest);
  if (!c || !l) return current === latest ? "OK" : "UNKNOWN";
  if (l[0] > c[0]) return "MAJOR";
  if (l[0] === c[0] && l[1] > c[1]) return "MINOR";
  if (l[0] === c[0] && l[1] === c[1] && l[2] > c[2]) return "PATCH";
  return "OK";
}

function isStableVersion(v) {
  return /^\d+\.\d+\.\d+$/.test(v);
}

async function fetchLatestNpm(pkgName) {
  const url = `https://registry.npmjs.org/${encodeURIComponent(pkgName)}/latest`;
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return String(data.version ?? "");
}

async function fetchLatestNuget(pkgId) {
  const url = `https://api.nuget.org/v3-flatcontainer/${pkgId.toLowerCase()}/index.json`;
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const stable = (data.versions ?? []).filter((v) => /^\d+\.\d+\.\d+$/.test(v));
  if (stable.length === 0) throw new Error("No stable version found");
  stable.sort(compareSemver);
  return stable[stable.length - 1];
}

async function fetchLatestSpringBootParent() {
  const url =
    "https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-starter-parent/maven-metadata.xml";
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  const versions = [...xml.matchAll(/<version>([^<]+)<\/version>/g)]
    .map((m) => m[1].trim())
    .filter((v) => isStableVersion(v));
  if (versions.length === 0) throw new Error("No stable version found");
  versions.sort(compareSemver);
  return versions[versions.length - 1];
}

async function runPool(items, fn) {
  const results = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const i = idx;
      idx += 1;
      results[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker));
  return results;
}

const VALID_TRACKS = new Set(["all", "aspnet", "spring", "nestjs"]);
if (!VALID_TRACKS.has(trackArg)) {
  console.error(`Track tidak dikenal: ${trackArg}. Gunakan aspnet, spring, nestjs, atau all.`);
  process.exit(2);
}

const tasks = [];

if (trackArg === "all" || trackArg === "aspnet") {
  const csprojRel = "01-aspnet-core/capstone-erp-manufaktur/kode/src/MiniErp.Api/MiniErp.Api.csproj";
  const csproj = readFileSync(join(ROOT, csprojRel), "utf8");
  for (const m of csproj.matchAll(/<PackageReference\s+Include="([^"]+)"\s+Version="([^"]+)"\s*\/>/g)) {
    tasks.push({
      track: "aspnet",
      label: "ASP.NET Core Capstone (Mini ERP)",
      file: csprojRel,
      ecosystem: "nuget",
      name: m[1],
      current: m[2],
    });
  }
}

if (trackArg === "all" || trackArg === "spring") {
  const pomRel = "02-spring-boot/capstone-core-banking/kode/pom.xml";
  const pom = readFileSync(join(ROOT, pomRel), "utf8");
  const parentMatch = pom.match(
    /<parent>[\s\S]*?<artifactId>spring-boot-starter-parent<\/artifactId>\s*<version>([^<]+)<\/version>/
  );
  if (parentMatch) {
    tasks.push({
      track: "spring",
      label: "Spring Boot Capstone (Core Banking)",
      file: pomRel,
      ecosystem: "maven",
      name: "spring-boot-starter-parent",
      current: parentMatch[1].trim(),
    });
  }
}

if (trackArg === "all" || trackArg === "nestjs") {
  const pkgRel = "03-nestjs/capstone-saas-booking/kode/package.json";
  const pkg = JSON.parse(readFileSync(join(ROOT, pkgRel), "utf8"));
  const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
  for (const [name, version] of Object.entries(deps).sort(([a], [b]) => a.localeCompare(b))) {
    if (String(version).startsWith("workspace:")) continue;
    tasks.push({
      track: "nestjs",
      label: "NestJS Capstone (SaaS Booking)",
      file: pkgRel,
      ecosystem: "npm",
      name,
      current: String(version),
    });
  }
}

const results = await runPool(tasks, async (t) => {
  try {
    const latest =
      t.ecosystem === "nuget"
        ? await fetchLatestNuget(t.name)
        : t.ecosystem === "maven"
          ? await fetchLatestSpringBootParent()
          : await fetchLatestNpm(t.name);
    return { ...t, latest, status: classify(t.current, latest) };
  } catch (err) {
    return { ...t, latest: "-", status: "ERROR", error: err instanceof Error ? err.message : String(err) };
  }
});

const summary = { OK: 0, PATCH: 0, MINOR: 0, MAJOR: 0, UNKNOWN: 0, ERROR: 0 };
for (const r of results) {
  summary[r.status] = (summary[r.status] ?? 0) + 1;
}

if (asJson) {
  console.log(JSON.stringify({ track: trackArg, summary, packages: results }, null, 2));
} else {
  const byLabel = new Map();
  for (const r of results) {
    if (!byLabel.has(r.label)) byLabel.set(r.label, []);
    byLabel.get(r.label).push(r);
  }
  for (const [label, rows] of byLabel.entries()) {
    console.log(`\n=== ${label} (${rows[0].file}) ===`);
    console.log(`${"Package".padEnd(46)} ${"Current".padEnd(12)} ${"Latest".padEnd(12)} Status`);
    console.log("-".repeat(82));
    for (const r of rows) {
      const extra = r.error ? ` (${r.error})` : "";
      console.log(`${r.name.padEnd(46)} ${r.current.padEnd(12)} ${r.latest.padEnd(12)} ${r.status}${extra}`);
    }
  }
  console.log(
    `\nRingkasan: ${results.length} paket — OK: ${summary.OK}, PATCH: ${summary.PATCH}, MINOR: ${summary.MINOR}, MAJOR: ${summary.MAJOR}, ERROR: ${summary.ERROR}`
  );
}

const shouldFail =
  (failOn === "major" && summary.MAJOR > 0) ||
  (failOn === "minor" && (summary.MAJOR > 0 || summary.MINOR > 0)) ||
  (failOn === "patch" && (summary.MAJOR > 0 || summary.MINOR > 0 || summary.PATCH > 0));

process.exit(shouldFail ? 1 : 0);
