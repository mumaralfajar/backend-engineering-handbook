// File: antrerapi-data/src/prisma/prisma-errors.ts
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';

export function mapPrismaErrorToHttp(error: unknown, resourceLabel: string): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      throw new ConflictException(`${resourceLabel} sudah terdaftar (duplikasi constraint unik).`);
    }
    // Foreign key: baris masih dirujuk (misalnya layanan yang sudah punya booking).
    if (error.code === 'P2003') {
      throw new ConflictException(`${resourceLabel} masih dipakai data lain.`);
    }
    if (error.code === 'P2025') {
      throw new NotFoundException(`${resourceLabel} tidak ditemukan.`);
    }
  }
  throw error;
}
