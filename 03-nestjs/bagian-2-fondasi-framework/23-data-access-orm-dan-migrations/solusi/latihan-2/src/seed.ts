// File: solusi/latihan-2/src/seed.ts
import type { PrismaClient } from './generated/prisma/client.js';

export async function seedVouchers(prisma: PrismaClient): Promise<void> {
  await prisma.voucherCode.upsert({
    where: { code: 'HEMAT15K' },
    update: { discountIdr: 15000n, durationDays: 30 },
    create: { code: 'HEMAT15K', discountIdr: 15000n, durationDays: 30 },
  });

  await prisma.voucherCode.upsert({
    where: { code: 'PRO30K' },
    update: { discountIdr: 30000n, durationDays: 60 },
    create: { code: 'PRO30K', discountIdr: 30000n, durationDays: 60 },
  });
}
