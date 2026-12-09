// File: solusi/latihan-1/src/package.service.ts
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, type PrismaClient } from './generated/prisma/client.js';

export interface PackageDto {
  code: string;
  name: string;
  serviceCodes: string[];
  /** Jumlah harga layanan dalam rupiah utuh, string karena bigint tidak bisa menjadi JSON. */
  totalPriceIdr: string;
}

export interface CreatePackageInput {
  code: string;
  name: string;
  serviceCodes: string[];
}

export class PackageService {
  private readonly prisma: PrismaClient;

  public constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  public async create(tenantId: string, input: CreatePackageInput): Promise<void> {
    const serviceCodes = [...new Set(input.serviceCodes.map((code) => code.trim().toUpperCase()))];
    if (serviceCodes.length === 0 || serviceCodes.length > 20) {
      throw new BadRequestException('Paket harus berisi 1 sampai 20 layanan berbeda.');
    }
    // Layanan dicari di dalam tenant yang sama. Kode milik tenant lain dianggap tidak ada.
    const services = await this.prisma.serviceItem.findMany({
      where: { tenantId, code: { in: serviceCodes } },
      select: { id: true },
    });
    if (services.length !== serviceCodes.length) {
      throw new NotFoundException('Ada layanan yang tidak ditemukan.');
    }
    try {
      // Satu nested write = satu transaksi: paket dan semua barisnya jadi, atau tidak sama sekali.
      await this.prisma.servicePackage.create({
        data: {
          tenantId,
          code: input.code.trim().toUpperCase(),
          name: input.name,
          items: { create: services.map((service) => ({ serviceId: service.id })) },
        },
      });
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Kode paket sudah dipakai.');
      }
      throw error;
    }
  }

  public async list(tenantId: string): Promise<PackageDto[]> {
    // Tiga query berapa pun jumlah paketnya: paket, baris penghubung, layanan.
    const packages = await this.prisma.servicePackage.findMany({
      where: { tenantId },
      orderBy: { code: 'asc' },
      select: {
        code: true,
        name: true,
        items: {
          select: { service: { select: { code: true, priceIdr: true } } },
          orderBy: { service: { code: 'asc' } },
        },
      },
    });
    return packages.map((pack) => ({
      code: pack.code,
      name: pack.name,
      serviceCodes: pack.items.map((item) => item.service.code),
      totalPriceIdr: pack.items
        .reduce((sum, item) => sum + item.service.priceIdr, 0n)
        .toString(),
    }));
  }
}
