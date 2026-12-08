import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { AppointmentQueryService } from '../src/appointment-query.service.js';

describe('Latihan 3 · Keyset Cursor Pagination & Sort Allow-list', () => {
  it('menelusuri halaman cursor secara berurutan dan menolak sort di luar allow-list', () => {
    const service = new AppointmentQueryService();

    const page1 = service.listCursor({ tenant: 'salon-melati', size: 2 });
    expect(page1.items.map((item) => item.id)).toEqual(['apt-001', 'apt-002']);
    expect(page1.hasMore).toBe(true);
    expect(page1.nextCursor).not.toBeNull();

    const page2 = service.listCursor({
      tenant: 'salon-melati',
      size: 2,
      after: page1.nextCursor ?? undefined,
    });
    expect(page2.items.map((item) => item.id)).toEqual(['apt-003', 'apt-004']);
    expect(page2.hasMore).toBe(false);
    expect(page2.nextCursor).toBeNull();

    expect(() => service.listOffset({ sort: 'secret:desc' })).toThrowError(
      BadRequestException,
    );
  });
});
