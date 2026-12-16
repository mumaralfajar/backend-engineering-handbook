import fs from 'node:fs';
import path from 'node:path';

export function checkCrossModuleInternalImports(srcRoot: string): string[] {
  const violations: string[] = [];
  const modulesDir = path.join(srcRoot, 'modules');
  if (!fs.existsSync(modulesDir)) return violations;

  for (const modName of fs.readdirSync(modulesDir)) {
    const modDir = path.join(modulesDir, modName);
    for (const file of walkTs(modDir)) {
      const content = fs.readFileSync(file, 'utf8');
      for (const line of content.split(/\r?\n/)) {
        const match = line.match(/from\s+['"]([^'"]+)['"]/);
        if (!match) continue;
        const spec = match[1];
        if (spec.includes('/internal/') && spec.startsWith('..')) {
          violations.push(`${path.relative(srcRoot, file)} -> ${spec}`);
        }
      }
    }
  }
  return violations;
}

export function hasForbiddenInternalImport(sourceCode: string): boolean {
  return /from\s+['"]\.\.[^'"]*\/internal\/[^'"]+['"]/.test(sourceCode);
}

function walkTs(dir: string, out: string[] = []): string[] {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkTs(p, out);
    else if (ent.name.endsWith('.ts')) out.push(p);
  }
  return out;
}
