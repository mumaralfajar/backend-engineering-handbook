import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import {
  type ServiceBillingRecord,
  toPublicServiceDto,
  toPublicServiceV2Dto,
} from '../src/service-mapper.js';

describe('Latihan 2 · DTO Shaping dan Serialisasi bigint', () => {
  it('menghilangkan field sensitif dan menserialisasi bigint rupiah besar secara presisi', () => {
    const entity: ServiceBillingRecord = {
      id: 'svc-vip-01',
      tenant: 'salon-melati',
      title: 'Paket Bridal Eksklusif',
      priceIdr: 9007199254740995n,
      internalCostIdr: 4200000n,
      staffPinHash: 'sha256:secret',
    };

    const v1 = toPublicServiceDto(entity);
    const v2 = toPublicServiceV2Dto(entity);

    const parsedV1 = JSON.parse(JSON.stringify(v1)) as Record<string, unknown>;
    const parsedV2 = JSON.parse(JSON.stringify(v2)) as Record<string, unknown>;

    expect(parsedV1['priceIdr']).toBe('9007199254740995');
    expect(parsedV1['internalCostIdr']).toBeUndefined();
    expect(parsedV1['staffPinHash']).toBeUndefined();
    expect(parsedV2['pricing']).toEqual({
      amountIdr: '9007199254740995',
      currency: 'IDR',
    });
  });
});
