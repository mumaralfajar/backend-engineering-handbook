import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { TenantsService, type TenantProfile } from './tenants.service.js';

@Controller('api/v1/tenants')
export class TenantsController {
  private readonly tenantsService: TenantsService;

  constructor(tenantsService: TenantsService) {
    this.tenantsService = tenantsService;
  }

  @Get()
  findAll(): readonly TenantProfile[] {
    return this.tenantsService.listAll();
  }

  @Get(':slug')
  findOne(@Param('slug') slug: string): TenantProfile {
    const found = this.tenantsService.findBySlug(slug);
    if (!found) {
      throw new NotFoundException(`Tenant '${slug}' tidak ditemukan.`);
    }
    return found;
  }
}
