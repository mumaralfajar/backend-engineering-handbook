import { BadRequestException, Injectable } from '@nestjs/common';
import { z } from 'zod';

export type WorkspaceGraph = Record<string, string[]>;

export const SharedEventEnvelopeSchema = z.object({
  eventId: z.string().min(10),
  type: z.string().regex(/^[a-z]+\.[a-z0-9.-]+$/),
  version: z.number().int().positive(),
  tenantId: z.string().min(1),
  occurredAt: z.string().datetime(),
  payload: z.record(z.string(), z.unknown()),
});

@Injectable()
export class MonorepoGraphService {
  validateDependencyBoundaries(graph: WorkspaceGraph): string[] {
    const violations: string[] = [];
    for (const [pkg, deps] of Object.entries(graph)) {
      if (pkg.startsWith('libs/')) {
        for (const dep of deps) {
          if (dep.startsWith('apps/')) {
            violations.push(`${pkg} tidak boleh bergantung pada ${dep}`);
          }
        }
      }
    }
    return violations;
  }

  detectCycles(graph: WorkspaceGraph): string[][] {
    const visited = new Set<string>();
    const stack = new Set<string>();
    const cycles: string[][] = [];

    const dfs = (node: string, path: string[]) => {
      visited.add(node);
      stack.add(node);
      for (const dep of graph[node] ?? []) {
        if (stack.has(dep)) {
          cycles.push([...path, dep]);
        } else if (!visited.has(dep)) {
          dfs(dep, [...path, dep]);
        }
      }
      stack.delete(node);
    };

    for (const node of Object.keys(graph)) {
      if (!visited.has(node)) {
        dfs(node, [node]);
      }
    }
    return cycles;
  }

  computeAffectedApps(graph: WorkspaceGraph, changedPackages: string[]): string[] {
    const changed = new Set(changedPackages);
    let added = true;
    while (added) {
      added = false;
      for (const [pkg, deps] of Object.entries(graph)) {
        if (!changed.has(pkg) && deps.some((d) => changed.has(d))) {
          changed.add(pkg);
          added = true;
        }
      }
    }
    return Array.from(changed).filter((pkg) => pkg.startsWith('apps/')).sort();
  }

  parseSharedEventEnvelope(input: unknown) {
    const parsed = SharedEventEnvelopeSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequestException('Event envelope tidak sesuai kontrak libs/contracts');
    }
    return parsed.data;
  }
}
