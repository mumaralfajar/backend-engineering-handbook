import { Injectable } from '@nestjs/common';

export interface TenantProfile {
  readonly slug: string;
  readonly name: string;
  readonly timeZone: string;
}

@Injectable()
export class TenantsService {
  private readonly tenants: readonly TenantProfile[] = [
    { slug: 'salon-melati', name: 'Salon Melati', timeZone: 'Asia/Jakarta' },
    { slug: 'studio-senja', name: 'Studio Senja', timeZone: 'Asia/Makassar' },
  ];

  listAll(): readonly TenantProfile[] {
    return this.tenants;
  }

  findBySlug(slug: string): TenantProfile | undefined {
    return this.tenants.find((t) => t.slug === slug);
  }
}
