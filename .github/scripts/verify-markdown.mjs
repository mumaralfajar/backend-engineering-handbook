import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SCRIPT_DIR, "../..");
const IGNORED_DIRS = new Set([
  ".git",
  "node_modules",
  "bin",
  "obj",
  "target",
  "dist",
  ".angular",
  ".next",
]);
const VALID_MERMAID_HEADER_RE =
  /^(?:(flowchart|graph)\s+(?:TB|TD|BT|RL|LR)\b|sequenceDiagram\b|stateDiagram(?:-v2)?\b|classDiagram\b|erDiagram\b|xychart-beta\b)/;
const HEADING_RE = /^(#{1,6})\s+(.+?)\s*#*\s*$/;

function collectMarkdownFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        results.push(...collectMarkdownFiles(path.join(dir, entry.name)));
      }
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      results.push(path.join(dir, entry.name));
    }
  }
  return results.sort();
}

function existsCaseSensitive(targetPath) {
  if (!fs.existsSync(targetPath)) return false;
  const rel = path.relative(ROOT_DIR, targetPath);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    return fs.existsSync(targetPath);
  }
  const segments = rel.split(path.sep).filter(Boolean);
  let cursor = ROOT_DIR;
  for (const seg of segments) {
    const entries = fs.readdirSync(cursor);
    if (!entries.includes(seg)) {
      return false;
    }
    cursor = path.join(cursor, seg);
  }
  return true;
}

function stripInlineCodeSpans(line) {
  return line.replace(/(`+)([\s\S]*?)\1/g, "");
}

function githubSlug(rawHeading) {
  return rawHeading
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/[*~]/g, "")
    .replace(/(^|\s)_+|_+(\s|$)/g, "$1$2")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_\-\s]/gu, "")
    .replace(/\s/g, "-");
}

const files = collectMarkdownFiles(ROOT_DIR);
const errors = [];
const fileData = [];
const anchorsByRel = new Map();

for (const filePath of files) {
  const relFile = path.relative(ROOT_DIR, filePath).replace(/\\/g, "/");
  const normalized = fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");

  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;
  let inMermaid = false;
  let mermaidStartLine = 0;
  let mermaidCheckedHeader = false;
  let mermaidValidHeader = false;
  let inMermaidFrontmatter = false;
  const nonFenceLines = [];
  const anchors = new Set();
  const slugCounts = new Map();
  const proseWords = [];
  const urls = [];
  let kriteriaCount = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const lineNo = i + 1;

    if (!inFence) {
      const btOpen = line.match(/^\s*(`{3,})([^`]*)$/);
      const tildeOpen = !btOpen ? line.match(/^\s*(~{3,})(.*)$/) : null;
      const fenceOpen = btOpen || tildeOpen;
      if (fenceOpen) {
        inFence = true;
        fenceChar = fenceOpen[1][0];
        fenceLen = fenceOpen[1].length;
        const lang = fenceOpen[2].trim().split(/\s+/)[0];
        if (lang === "mermaid") {
          inMermaid = true;
          mermaidStartLine = lineNo;
          mermaidCheckedHeader = false;
          mermaidValidHeader = false;
          inMermaidFrontmatter = false;
        }
        continue;
      }

      const lineNoCode = stripInlineCodeSpans(line);
      if (/\b(TODO|TBD)\b/.test(lineNoCode)) {
        errors.push(`${relFile}:${lineNo} contains placeholder TODO/TBD`);
      }
      if (!relFile.startsWith("_template/") && (/\bPT Jati Rekaan Furnitur(?!a)\b/.test(lineNoCode) || /\bPT Karya Logam\b/.test(lineNoCode))) {
        errors.push(`${relFile}:${lineNo} contains non-canonical company name (use PT Jati Rekaan Furnitama)`);
      }
      const wordsInLine = line.match(/\S+/g);
      if (wordsInLine) proseWords.push(...wordsInLine);
      for (const u of line.matchAll(/https?:\/\/[^\s)>]+/g)) {
        urls.push(u[0]);
      }
      const kritMatches = line.match(/Kriteria selesai/g);
      if (kritMatches) kriteriaCount += kritMatches.length;

      for (const m of lineNoCode.matchAll(/<a\s+(?:id|name)=["']([^"']+)["'][^>]*>/gi)) {
        anchors.add(m[1]);
      }

      const headingMatch = line.match(HEADING_RE);
      if (headingMatch) {
        const base = githubSlug(headingMatch[2]);
        if (base) {
          const seen = slugCounts.get(base) ?? 0;
          slugCounts.set(base, seen + 1);
          anchors.add(seen === 0 ? base : `${base}-${seen}`);
        }
      }

      nonFenceLines.push({ lineNo, line });
      continue;
    }

    const closeRe = new RegExp(`^\\s*(\\${fenceChar}{${fenceLen},})\\s*$`);
    if (closeRe.test(line)) {
      if (inMermaid && !mermaidValidHeader) {
        errors.push(`${relFile}:${mermaidStartLine} Mermaid block missing valid diagram header`);
      }
      inFence = false;
      fenceChar = "";
      fenceLen = 0;
      inMermaid = false;
      continue;
    }

    if (inMermaid) {
      const trimmed = line.trim();
      if (!mermaidCheckedHeader) {
        if (trimmed === "---") {
          inMermaidFrontmatter = !inMermaidFrontmatter;
        } else if (!inMermaidFrontmatter && trimmed.length > 0 && !trimmed.startsWith("%%")) {
          mermaidCheckedHeader = true;
          mermaidValidHeader = VALID_MERMAID_HEADER_RE.test(trimmed);
        }
      }
      if (/<br\s*\/?>/i.test(line)) {
        errors.push(`${relFile}:${lineNo} contains raw HTML <br> inside Mermaid diagram`);
      }
    }
  }

  if (inFence) {
    errors.push(`${relFile}: unclosed fenced code block at EOF`);
  }

  anchorsByRel.set(relFile, anchors);
  fileData.push({
    filePath,
    relFile,
    nonFenceLines,
    proseWordCount: proseWords.length,
    urlCount: urls.length,
    kriteriaCount,
    normalized,
  });
}

const REQUIRED_BAGIAN_3_7_H2 = [
  "## Tujuan pembelajaran",
  "## Konsep",
  "## Praktik",
  "## Konvensi & best practice production",
  "## Kesalahan umum (anti-pattern)",
  "## Latihan",
  "## Ringkasan",
  "## Referensi resmi",
  "## Checkpoint capstone",
];

const REQUIRED_PERBANDINGAN_H2 = [
  "## Tujuan pembelajaran",
  "## Ringkasan",
  "## Referensi resmi",
];

for (const { relFile, proseWordCount, urlCount, kriteriaCount, normalized } of fileData) {
  const modMatch = relFile.match(/^0[123]-[^/]+\/bagian-[2-7][^/]*\/(\d+)-[^/]+\/README\.md$/);
  if (modMatch) {
    const modNum = Number(modMatch[1]);
    if (proseWordCount < 3500) {
      errors.push(`${relFile}: prose word count ${proseWordCount} < 3500`);
    }
    if (modNum >= 25) {
      for (const heading of REQUIRED_BAGIAN_3_7_H2) {
        if (!normalized.includes(heading)) {
          errors.push(`${relFile}: missing required heading '${heading}'`);
        }
      }
      if (kriteriaCount < 4) {
        errors.push(`${relFile}: expected >= 4 'Kriteria selesai' bullets, found ${kriteriaCount}`);
      }
      if (urlCount < 3) {
        errors.push(`${relFile}: expected >= 3 official URLs, found ${urlCount}`);
      }
    }
  }

  if (/^04-perbandingan\/P0[1-9]-[^/]+\/README\.md$/.test(relFile)) {
    if (proseWordCount < 2500) {
      errors.push(`${relFile}: prose word count ${proseWordCount} < 2500`);
    }
    for (const heading of REQUIRED_PERBANDINGAN_H2) {
      if (!normalized.includes(heading)) {
        errors.push(`${relFile}: missing required heading '${heading}'`);
      }
    }
    if (kriteriaCount < 2) {
      errors.push(`${relFile}: expected >= 2 'Kriteria selesai' bullets, found ${kriteriaCount}`);
    }
    if (urlCount < 3) {
      errors.push(`${relFile}: expected >= 3 official URLs, found ${urlCount}`);
    }
  }
}

for (const { filePath, relFile, nonFenceLines } of fileData) {
  if (relFile.startsWith("_template/")) continue;

  for (const { lineNo, line } of nonFenceLines) {
    const cleanLine = stripInlineCodeSpans(line);
    const linkPattern = /\]\(\s*([^\s)]+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g;
    let match;
    while ((match = linkPattern.exec(cleanLine)) !== null) {
      const rawTarget = match[1].trim().replace(/^<|>$/g, "");
      if (!rawTarget || /^(https?:|mailto:|file:|data:)/i.test(rawTarget)) {
        continue;
      }

      if (rawTarget.startsWith("#")) {
        let fragment = rawTarget.slice(1);
        try {
          fragment = decodeURIComponent(fragment);
        } catch {
          // Keep raw if malformed percent encoding
        }
        const selfAnchors = anchorsByRel.get(relFile);
        if (!selfAnchors || !selfAnchors.has(fragment)) {
          errors.push(`${relFile}:${lineNo} broken internal anchor -> ${rawTarget}`);
        }
        continue;
      }

      const hashIdx = rawTarget.indexOf("#");
      const rawPathWithQuery = hashIdx >= 0 ? rawTarget.slice(0, hashIdx) : rawTarget;
      let fragment = hashIdx >= 0 ? rawTarget.slice(hashIdx + 1) : "";
      let targetPathPart = rawPathWithQuery.split("?")[0];
      if (!targetPathPart) continue;
      try {
        targetPathPart = decodeURIComponent(targetPathPart);
        if (fragment) fragment = decodeURIComponent(fragment);
      } catch {
        // Keep raw if malformed percent encoding so check fails cleanly
      }

      const resolved = targetPathPart.startsWith("/")
        ? path.resolve(ROOT_DIR, targetPathPart.slice(1))
        : path.resolve(path.dirname(filePath), targetPathPart);

      if (!existsCaseSensitive(resolved)) {
        errors.push(`${relFile}:${lineNo} broken relative link -> ${rawTarget}`);
        continue;
      }

      if (fragment && resolved.endsWith(".md")) {
        const targetRel = path.relative(ROOT_DIR, resolved).replace(/\\/g, "/");
        const targetAnchors = anchorsByRel.get(targetRel);
        if (targetAnchors && !targetAnchors.has(fragment)) {
          errors.push(`${relFile}:${lineNo} broken relative anchor -> ${rawTarget}`);
        }
      }
    }
  }
}

console.log(`Scanned ${files.length} Markdown file(s).`);
if (errors.length > 0) {
  console.error(`Found ${errors.length} integrity error(s):`);
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log("All relative links, anchors, code fences, Mermaid diagrams, placeholders, company names, and module depth checks verified OK.");
