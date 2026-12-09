// File: solusi/latihan-4/src/staff.service.ts
import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { StaffProfileEntity } from './staff-profile.entity.js';

function isPgUnique(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const obj = error as { code?: unknown; driverError?: { code?: unknown } };
  return obj.code === '23505' || obj.driverError?.code === '23505';
}

@Injectable()
export class StaffService {
  private readonly repository: Repository<StaffProfileEntity>;

  public constructor(
    @InjectRepository(StaffProfileEntity)
    repository: Repository<StaffProfileEntity>,
  ) {
    this.repository = repository;
  }

  public async register(input: {
    tenantId: string;
    code: string;
    fullName: string;
    baseRateIdr: bigint;
  }): Promise<StaffProfileEntity> {
    const entity = this.repository.create({
      tenantId: input.tenantId,
      code: input.code.trim().toUpperCase(),
      fullName: input.fullName.trim(),
      baseRateIdr: input.baseRateIdr,
    });
    try {
      return await this.repository.save(entity);
    } catch (error: unknown) {
      if (isPgUnique(error)) {
        throw new ConflictException(`Kode staf ${entity.code} sudah terdaftar.`);
      }
      throw error;
    }
  }

  public async listByTenant(tenantId: string): Promise<StaffProfileEntity[]> {
    return this.repository.find({ where: { tenantId }, order: { code: 'ASC' } });
  }
}
