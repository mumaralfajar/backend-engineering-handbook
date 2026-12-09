// File: solusi/latihan-1/src/package.service.ts
import { ConflictException } from '@nestjs/common';
import { Prisma, type PrismaClient } from './generated/prisma/client.js';

export interface PackageDto {
  id: string;
  tenantSlug: string;
  code: string;
  name: string;
  priceIdr: string;
}

export class PackageService {
  private readonly prisma: PrismaClient;

  public constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  public async create(input: {
    tenantSlug: string;
    code: string;
    name: string;
    priceIdr: bigint;
  }): Promise<PackageDto> {
    try {
      const created = await this.prisma.bookingPackage.create({
        data: {
          tenantSlug: input.tenantSlug.trim().toLowerCase(),
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          priceIdr: input.priceIdr,
        },
      });
      return {
        id: created.id,
        tenantSlug: created.tenantSlug,
        code: created.code,
        name: created.name,
        priceIdr: created.priceIdr.toString(),
      };
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`Paket ${input.code} sudah terdaftar.`);
      }
      throw error;
    }
  }

  public async listByTenant(tenantSlug: string): Promise<PackageDto[]> {
    const rows = await this.prisma.bookingPackage.findMany({
      where: { tenantSlug: tenantSlug.trim().toLowerCase(), isActive: true },
      orderBy: { code: 'asc' },
    });
    return rows.map((row) => ({
      id: row.id,
      tenantSlug: row.tenantSlug,
      code: row.code,
      name: row.name,
      priceIdr: row.priceIdr.toString(),
    }));
  }
}
