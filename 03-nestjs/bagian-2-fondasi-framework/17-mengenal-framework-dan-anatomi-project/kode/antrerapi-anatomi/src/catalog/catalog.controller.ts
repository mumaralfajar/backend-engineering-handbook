// File: antrerapi-anatomi/src/catalog/catalog.controller.ts
import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { CatalogService, type SalonServiceDto } from './catalog.service.js';

@Controller('api/v1/services')
export class CatalogController {
  private readonly catalogService: CatalogService;

  constructor(catalogService: CatalogService) {
    this.catalogService = catalogService;
  }

  @Get()
  findAll(): readonly SalonServiceDto[] {
    return this.catalogService.listAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string): SalonServiceDto {
    const found = this.catalogService.findById(id);
    if (!found) {
      throw new NotFoundException(`Layanan '${id}' tidak ditemukan.`);
    }
    return found;
  }
}
