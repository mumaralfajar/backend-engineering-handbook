import 'reflect-metadata';
import path from 'node:path';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { checkCrossModuleInternalImports, hasForbiddenInternalImport } from '../src/boundary-checker.js';
import { BookingFacade } from '../src/modules/booking/index.js';

describe('Modul 37 · Modular Monolith Boundaries', () => {
  it('mengizinkan komunikasi antarmodul lewat public barrel index.ts', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const booking = moduleRef.get(BookingFacade);

    const ok = booking.createBooking('ten-a', 'bk-50');
    expect(ok.status).toBe('CONFIRMED');
    expect(() => booking.createBooking('ten-a', 'bk-51')).toThrow();
  });

  it('menegakkan aturan batas impor ala dependency-cruiser', () => {
    const srcRoot = path.resolve(import.meta.dirname, '../src');
    expect(checkCrossModuleInternalImports(srcRoot)).toEqual([]);

    const badSnippet = `import { InternalBillingStore } from '../billing/internal/billing.store.js';`;
    expect(hasForbiddenInternalImport(badSnippet)).toBe(true);
  });
});
