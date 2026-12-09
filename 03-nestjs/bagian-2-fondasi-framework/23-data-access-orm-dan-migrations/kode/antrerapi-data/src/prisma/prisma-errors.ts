// File: antrerapi-data/src/prisma/prisma-errors.ts
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';

export function mapPrismaErrorToHttp(error: unknown, resourceLabel: string): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      throw new ConflictException(`${resourceLabel} sudah terdaftar (duplikasi constraint unik).`);
    }
    if (error.code === 'P2025') {
      throw new NotFoundException(`${resourceLabel} tidak ditemukan.`);
    }
  }
  throw error;
}
