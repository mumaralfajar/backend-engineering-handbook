// File: antrerapi-rest/src/services/services.controller.ts
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Res,
  VERSION_NEUTRAL,
  Version,
} from '@nestjs/common';
import { ServiceCatalogService } from './service-catalog.service.js';
import {
  type CreateServiceBody,
  type CursorPageDto,
  type OffsetPageDto,
  type ServiceDtoV1,
  type ServiceDtoV2,
  toServiceV1,
  toServiceV2,
} from './service.types.js';

export interface HeaderWriter {
  setHeader(name: string, value: string): unknown;
}

@Controller('services')
export class ServicesController {
  private readonly catalog: ServiceCatalogService;

  constructor(@Inject(ServiceCatalogService) catalog: ServiceCatalogService) {
    this.catalog = catalog;
  }

  @Get('ping')
  @Version(VERSION_NEUTRAL)
  ping(): { status: string; service: string } {
    return { status: 'ok', service: 'antrerapi-catalog' };
  }

  @Get()
  @Version('1')
  listV1(
    @Query('page') pageRaw?: string,
    @Query('size') sizeRaw?: string,
    @Query('tenant') tenant?: string,
    @Query('category') category?: string,
    @Query('sort') sort?: string,
  ): OffsetPageDto<ServiceDtoV1> {
    const result = this.catalog.queryOffset({
      page: parseOptionalPositiveInt(pageRaw, 'page'),
      size: parseOptionalPositiveInt(sizeRaw, 'size'),
      tenant,
      category,
      sort,
    });

    return {
      ...result,
      items: result.items.map(toServiceV1),
    };
  }

  // Rute statis 'cursor' wajib dideklarasikan sebelum ':id'.
  @Get('cursor')
  @Version('1')
  listCursorV1(
    @Query('after') after?: string,
    @Query('size') sizeRaw?: string,
    @Query('tenant') tenant?: string,
    @Query('category') category?: string,
  ): CursorPageDto<ServiceDtoV1> {
    const result = this.catalog.queryCursor({
      after,
      size: parseOptionalPositiveInt(sizeRaw, 'size'),
      tenant,
      category,
    });

    return {
      ...result,
      items: result.items.map(toServiceV1),
    };
  }

  @Get(':id')
  @Version('1')
  getOneV1(@Param('id') id: string): ServiceDtoV1 {
    return toServiceV1(this.catalog.findById(id));
  }

  @Post()
  @Version('1')
  @HttpCode(HttpStatus.CREATED)
  @Header('X-Service-Catalog', 'AntreRapi')
  createV1(
    @Body() body: CreateServiceBody,
    @Res({ passthrough: true }) res: HeaderWriter,
  ): ServiceDtoV1 {
    const created = this.catalog.create(body);
    res.setHeader('Location', `/v1/services/${created.id}`);
    return toServiceV1(created);
  }

  @Get()
  @Version('2')
  listV2(
    @Query('page') pageRaw?: string,
    @Query('size') sizeRaw?: string,
    @Query('tenant') tenant?: string,
    @Query('category') category?: string,
    @Query('sort') sort?: string,
  ): OffsetPageDto<ServiceDtoV2> {
    const result = this.catalog.queryOffset({
      page: parseOptionalPositiveInt(pageRaw, 'page'),
      size: parseOptionalPositiveInt(sizeRaw, 'size'),
      tenant,
      category,
      sort,
    });

    return {
      ...result,
      items: result.items.map(toServiceV2),
    };
  }

  @Get(':id')
  @Version('2')
  getOneV2(@Param('id') id: string): ServiceDtoV2 {
    return toServiceV2(this.catalog.findById(id));
  }
}

function parseOptionalPositiveInt(
  raw: string | undefined,
  field: string,
): number | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (!/^\d+$/.test(raw)) {
    throw new BadRequestException(
      `Query parameter ${field} harus berupa angka bulat.`,
    );
  }
  return Number.parseInt(raw, 10);
}
