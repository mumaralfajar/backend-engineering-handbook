// File: antrerapi-rest/src/services/service.types.ts
export type TenantSlug = 'salon-melati' | 'studio-senja';
export type TenantTimeZone = 'Asia/Jakarta' | 'Asia/Makassar';

export interface BookingServiceEntity {
  id: string;
  tenant: TenantSlug;
  timeZone: TenantTimeZone;
  code: string;
  name: string;
  category: string;
  durationMinutes: number;
  priceIdr: bigint;
  internalMarginBps: number;
  createdAtUtc: string;
}

export interface ServiceDtoV1 {
  id: string;
  tenant: TenantSlug;
  timeZone: TenantTimeZone;
  code: string;
  name: string;
  category: string;
  durationMinutes: number;
  priceIdr: string;
  createdAtUtc: string;
}

export interface ServiceDtoV2 {
  id: string;
  tenant: TenantSlug;
  timeZone: TenantTimeZone;
  code: string;
  name: string;
  category: string;
  durationMinutes: number;
  pricing: {
    amountIdr: string;
    currency: 'IDR';
  };
  createdAtUtc: string;
}

export interface CreateServiceBody {
  tenant?: unknown;
  code?: unknown;
  name?: unknown;
  category?: unknown;
  durationMinutes?: unknown;
  priceIdr?: unknown;
}

export interface OffsetPageDto<T> {
  items: T[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
  sort: string;
}

export interface CursorPageDto<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
  size: number;
}

export function toServiceV1(entity: BookingServiceEntity): ServiceDtoV1 {
  return {
    id: entity.id,
    tenant: entity.tenant,
    timeZone: entity.timeZone,
    code: entity.code,
    name: entity.name,
    category: entity.category,
    durationMinutes: entity.durationMinutes,
    // bigint diserialisasikan secara eksplisit agar JSON.stringify tidak melempar TypeError.
    priceIdr: entity.priceIdr.toString(),
    createdAtUtc: entity.createdAtUtc,
  };
}

export function toServiceV2(entity: BookingServiceEntity): ServiceDtoV2 {
  return {
    id: entity.id,
    tenant: entity.tenant,
    timeZone: entity.timeZone,
    code: entity.code,
    name: entity.name,
    category: entity.category,
    durationMinutes: entity.durationMinutes,
    pricing: {
      amountIdr: entity.priceIdr.toString(),
      currency: 'IDR',
    },
    createdAtUtc: entity.createdAtUtc,
  };
}
