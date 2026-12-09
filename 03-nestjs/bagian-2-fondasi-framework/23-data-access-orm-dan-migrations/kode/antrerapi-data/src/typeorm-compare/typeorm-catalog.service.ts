// File: antrerapi-data/src/typeorm-compare/typeorm-catalog.service.ts
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { TypeormServiceItemEntity } from './service-item.entity.js';

export interface CreateTypeormServiceInput {
  tenantId: string;
  code: string;
  name: string;
  durationMinutes: number;
  priceIdr: bigint;
}

function isPgUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const errRecord = error as { code?: unknown; driverError?: { code?: unknown } };
  return errRecord.code === '23505' || errRecord.driverError?.code === '23505';
}

@Injectable()
export class TypeormCatalogService {
  private readonly repository: Repository<TypeormServiceItemEntity>;

  public constructor(
    @InjectRepository(TypeormServiceItemEntity)
    repository: Repository<TypeormServiceItemEntity>,
  ) {
    this.repository = repository;
  }

  public async listByTenant(tenantId: string): Promise<TypeormServiceItemEntity[]> {
    return this.repository.find({
      where: { tenantId, isActive: true },
      order: { code: 'ASC' },
    });
  }

  public async create(input: CreateTypeormServiceInput): Promise<TypeormServiceItemEntity> {
    const entity = this.repository.create({
      tenantId: input.tenantId,
      code: input.code.trim().toUpperCase(),
      name: input.name.trim(),
      durationMinutes: input.durationMinutes,
      priceIdr: input.priceIdr,
      isActive: true,
    });
    try {
      return await this.repository.save(entity);
    } catch (error: unknown) {
      if (isPgUniqueViolation(error)) {
        throw new ConflictException(`Kode layanan ${entity.code} sudah terdaftar untuk tenant ini.`);
      }
      throw error;
    }
  }

  public async updatePrice(
    tenantId: string,
    code: string,
    newPriceIdr: bigint,
  ): Promise<TypeormServiceItemEntity> {
    const existing = await this.repository.findOneBy({
      tenantId,
      code: code.trim().toUpperCase(),
    });
    if (!existing) {
      throw new NotFoundException(`Layanan ${code} tidak ditemukan.`);
    }
    existing.priceIdr = newPriceIdr;
    return this.repository.save(existing);
  }
}
