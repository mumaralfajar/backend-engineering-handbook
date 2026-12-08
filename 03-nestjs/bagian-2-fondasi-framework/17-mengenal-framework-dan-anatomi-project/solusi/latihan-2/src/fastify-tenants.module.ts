import { Controller, Get, Injectable, Module, NotFoundException, Param } from '@nestjs/common';

export interface TenantSummary {
  readonly slug: string;
  readonly timeZone: string;
}

@Injectable()
export class FastifyTenantsService {
  private readonly rows: readonly TenantSummary[] = [
    { slug: 'salon-melati', timeZone: 'Asia/Jakarta' },
    { slug: 'studio-senja', timeZone: 'Asia/Makassar' },
  ];

  listAll(): readonly TenantSummary[] {
    return this.rows;
  }

  findOne(slug: string): TenantSummary {
    const found = this.rows.find((row) => row.slug === slug);
    if (!found) {
      throw new NotFoundException(`Tenant '${slug}' tidak ditemukan.`);
    }
    return found;
  }
}

@Controller('api/v1/tenants')
export class FastifyTenantsController {
  private readonly service: FastifyTenantsService;

  constructor(service: FastifyTenantsService) {
    this.service = service;
  }

  @Get()
  listAll(): readonly TenantSummary[] {
    return this.service.listAll();
  }

  @Get(':slug')
  findOne(@Param('slug') slug: string): TenantSummary {
    return this.service.findOne(slug);
  }
}

@Module({
  controllers: [FastifyTenantsController],
  providers: [FastifyTenantsService],
})
export class FastifyTenantsModule {}
