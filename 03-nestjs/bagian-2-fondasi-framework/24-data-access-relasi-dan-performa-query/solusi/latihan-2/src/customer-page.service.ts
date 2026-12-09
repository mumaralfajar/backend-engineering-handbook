// File: solusi/latihan-2/src/customer-page.service.ts
import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import type { PrismaClient } from './generated/prisma/client.js';

export interface CustomerPage {
  data: Array<{ id: string; name: string }>;
  nextCursor: string | null;
}

const cursorSchema = z.strictObject({
  n: z
    .string()
    .max(80)
    // PostgreSQL menolak karakter NUL di teks, dan itu akan menjadi error 500.
    .refine((value) => !value.includes('\u0000')),
  i: z.uuid(),
});

function encodeCursor(row: { name: string; id: string }): string {
  return Buffer.from(JSON.stringify({ n: row.name, i: row.id })).toString('base64url');
}

function decodeCursor(raw: string): { n: string; i: string } {
  if (/^[A-Za-z0-9_-]{1,400}$/.test(raw)) {
    try {
      return cursorSchema.parse(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')));
    } catch {
      // Jatuh ke 400 di bawah.
    }
  }
  throw new BadRequestException('cursor tidak valid.');
}

export class CustomerPageService {
  private readonly prisma: PrismaClient;

  public constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  public async list(tenantId: string, limit: number, rawCursor?: string): Promise<CustomerPage> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestException('limit harus bilangan bulat 1 sampai 100.');
    }
    const cursor = rawCursor === undefined ? undefined : decodeCursor(rawCursor);
    const rows = await this.prisma.customer.findMany({
      where: {
        tenantId,
        // gte memberi batas bagi index; OR menyisihkan baris kembar yang sudah terbaca.
        ...(cursor
          ? {
              AND: [
                { name: { gte: cursor.n } },
                { OR: [{ name: { gt: cursor.n } }, { id: { gt: cursor.i } }] },
              ],
            }
          : {}),
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: limit + 1,
      select: { id: true, name: true },
    });
    const data = rows.slice(0, limit);
    const last = data.at(-1);
    return { data, nextCursor: rows.length > limit && last ? encodeCursor(last) : null };
  }
}
