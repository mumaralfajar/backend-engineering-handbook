// File: antrerapi-pipeline/src/tenancy/tenant-directory.ts
import { Injectable } from '@nestjs/common';

export type Feature = 'deposit';

export interface Tenant {
  readonly slug: string;
  readonly timeZone: 'Asia/Jakarta' | 'Asia/Makassar';
  readonly features: readonly Feature[];
}

// Data contoh di memori. Mulai modul 23 data tenant dibaca dari database.
const TENANTS: readonly Tenant[] = [
  { slug: 'salon-melati', timeZone: 'Asia/Jakarta', features: ['deposit'] },
  { slug: 'studio-senja', timeZone: 'Asia/Makassar', features: [] },
];

@Injectable()
export class TenantDirectory {
  find(slug: string): Tenant | undefined {
    return TENANTS.find((tenant) => tenant.slug === slug);
  }
}
