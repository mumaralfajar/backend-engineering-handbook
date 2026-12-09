// File: antrerapi-data/src/catalog/catalog.controller.ts
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import type { z } from 'zod';
import {
  createServiceSchema,
  type ServiceItemDto,
  updateServiceSchema,
} from './catalog.dto.js';
import { CatalogService } from './catalog.service.js';

function parseOrThrow<T>(schema: z.ZodType<T>, rawBody: unknown): T {
  const parsed = schema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestException(parsed.error.issues[0]?.message ?? 'Payload tidak valid.');
  }
  return parsed.data;
}

@Controller('api/v1/tenants/:tenantSlug/services')
export class CatalogController {
  private readonly catalogService: CatalogService;

  public constructor(@Inject(CatalogService) catalogService: CatalogService) {
    this.catalogService = catalogService;
  }

  @Get()
  public async list(@Param('tenantSlug') tenantSlug: string): Promise<ServiceItemDto[]> {
    return this.catalogService.listByTenantSlug(tenantSlug);
  }

  @Get(':code')
  public async getOne(
    @Param('tenantSlug') tenantSlug: string,
    @Param('code') code: string,
  ): Promise<ServiceItemDto> {
    return this.catalogService.getByCode(tenantSlug, code);
  }

  @Post()
  public async create(
    @Param('tenantSlug') tenantSlug: string,
    @Body() rawBody: unknown,
  ): Promise<ServiceItemDto> {
    const input = parseOrThrow(createServiceSchema, rawBody);
    return this.catalogService.create(tenantSlug, input);
  }

  @Patch(':code')
  public async update(
    @Param('tenantSlug') tenantSlug: string,
    @Param('code') code: string,
    @Body() rawBody: unknown,
  ): Promise<ServiceItemDto> {
    const input = parseOrThrow(updateServiceSchema, rawBody);
    return this.catalogService.update(tenantSlug, code, input);
  }

  @Delete(':code')
  @HttpCode(HttpStatus.NO_CONTENT)
  public async remove(
    @Param('tenantSlug') tenantSlug: string,
    @Param('code') code: string,
  ): Promise<void> {
    await this.catalogService.remove(tenantSlug, code);
  }
}
