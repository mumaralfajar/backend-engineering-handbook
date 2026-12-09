// File: antrerapi-data/src/catalog/catalog.controller.ts
import {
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
  Query,
} from '@nestjs/common';
import { type Page, pageQuerySchema, parseOrThrow } from '../common/validation.js';
import {
  createServiceSchema,
  type ServiceItemDto,
  updateServiceSchema,
} from './catalog.dto.js';
import { CatalogService } from './catalog.service.js';

@Controller('api/v1/tenants/:tenantSlug/services')
export class CatalogController {
  private readonly catalogService: CatalogService;

  public constructor(@Inject(CatalogService) catalogService: CatalogService) {
    this.catalogService = catalogService;
  }

  @Get()
  public async list(
    @Param('tenantSlug') tenantSlug: string,
    @Query() rawQuery: unknown,
  ): Promise<Page<ServiceItemDto>> {
    const { page, size } = parseOrThrow(pageQuerySchema, rawQuery);
    return this.catalogService.listByTenantSlug(tenantSlug, page, size);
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
