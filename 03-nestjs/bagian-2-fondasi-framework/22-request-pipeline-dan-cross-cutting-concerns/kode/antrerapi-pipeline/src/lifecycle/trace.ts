// File: antrerapi-pipeline/src/lifecycle/trace.ts
import { BadRequestException } from '@nestjs/common';
import type { IncomingHttpHeaders } from 'node:http';

// Catatan urutan eksekusi. Sengaja global karena hanya dipakai demo dan test.
export const trace: string[] = [];

// Header X-Fail-At membuat satu komponen tertentu melempar exception.
export function step(label: string, headers: IncomingHttpHeaders): void {
  trace.push(label);
  if (headers['x-fail-at'] === label) {
    throw new BadRequestException(`gagal di ${label}`);
  }
}
