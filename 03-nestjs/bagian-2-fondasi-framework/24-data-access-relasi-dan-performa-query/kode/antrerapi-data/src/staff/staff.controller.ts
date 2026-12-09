// File: antrerapi-data/src/staff/staff.controller.ts
import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  Put,
  Query,
} from '@nestjs/common';
import { type Page, pageQuerySchema, parseOrThrow, uuidParam } from '../common/validation.js';
import { type StaffDto, StaffDirectoryService } from './staff.service.js';

@Controller('api/v1/tenants/:tenantSlug/staff')
export class StaffController {
  private readonly staff: StaffDirectoryService;

  public constructor(@Inject(StaffDirectoryService) staff: StaffDirectoryService) {
    this.staff = staff;
  }

  @Get()
  public async list(
    @Param('tenantSlug') tenantSlug: string,
    @Query() rawQuery: unknown,
  ): Promise<Page<StaffDto>> {
    const { page, size } = parseOrThrow(pageQuerySchema, rawQuery);
    return this.staff.list(tenantSlug, page, size);
  }

  @Put(':staffId/services/:code')
  @HttpCode(HttpStatus.NO_CONTENT)
  public async assignService(
    @Param('tenantSlug') tenantSlug: string,
    @Param('staffId') staffId: string,
    @Param('code') code: string,
  ): Promise<void> {
    // Pola diperiksa sebelum toUpperCase(): "ß" menjadi "SS" dan memanjangkan string.
    if (!uuidParam.safeParse(staffId).success || !/^[A-Za-z0-9-]{2,32}$/.test(code)) {
      throw new NotFoundException('Staf atau layanan tidak ditemukan.');
    }
    await this.staff.assignService(tenantSlug, staffId, code.toUpperCase());
  }
}
