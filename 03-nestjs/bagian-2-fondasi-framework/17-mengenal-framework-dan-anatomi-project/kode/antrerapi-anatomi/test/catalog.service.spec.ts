// File: antrerapi-anatomi/test/catalog.service.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { CatalogService } from '../src/catalog/catalog.service.js';

describe('CatalogService', () => {
  it('menyajikan layanan tenant dengan nominal rupiah utuh bertipe string di DTO', async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [CatalogService],
    }).compile();

    const service = moduleRef.get(CatalogService);
    const all = service.listAll();

    expect(all).toHaveLength(2);
    expect(all[0]).toMatchObject({
      id: 'srv-potong-cuci',
      tenantSlug: 'salon-melati',
      priceIdr: '85000',
    });
    expect(service.findById('srv-studio-potret')?.tenantSlug).toBe('studio-senja');
    expect(service.findById('srv-tidak-ada')).toBeUndefined();

    await moduleRef.close();
  });
});
