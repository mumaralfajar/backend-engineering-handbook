// File: solusi/latihan-4/src/visit-history.service.ts
import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import type { PrismaClient } from './generated/prisma/client.js';

const argsSchema = z.object({ tenantId: z.uuid(), customerId: z.uuid() });

export class VisitHistoryService {
  private readonly prisma: PrismaClient;

  public constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  /** 10 kunjungan terbaru satu pelanggan. */
  public async latest(tenantId: string, customerId: string) {
    const parsed = argsSchema.safeParse({ tenantId, customerId });
    if (!parsed.success) {
      throw new BadRequestException('tenantId dan customerId harus UUID.');
    }
    return this.prisma.visit.findMany({
      where: { tenantId, customerId },
      orderBy: { visitedAt: 'desc' },
      take: 10,
      select: { id: true, status: true, visitedAt: true },
    });
  }
}
