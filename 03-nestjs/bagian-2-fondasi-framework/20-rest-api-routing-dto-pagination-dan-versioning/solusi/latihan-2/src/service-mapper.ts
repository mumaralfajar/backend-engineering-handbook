export interface ServiceBillingRecord {
  id: string;
  tenant: 'salon-melati' | 'studio-senja';
  title: string;
  priceIdr: bigint;
  internalCostIdr: bigint;
  staffPinHash: string;
}

export interface PublicServiceDto {
  id: string;
  tenant: string;
  title: string;
  priceIdr: string;
}

export interface PublicServiceV2Dto {
  id: string;
  tenant: string;
  title: string;
  pricing: {
    amountIdr: string;
    currency: 'IDR';
  };
}

export function toPublicServiceDto(
  record: ServiceBillingRecord,
): PublicServiceDto {
  return {
    id: record.id,
    tenant: record.tenant,
    title: record.title,
    priceIdr: record.priceIdr.toString(),
  };
}

export function toPublicServiceV2Dto(
  record: ServiceBillingRecord,
): PublicServiceV2Dto {
  return {
    id: record.id,
    tenant: record.tenant,
    title: record.title,
    pricing: {
      amountIdr: record.priceIdr.toString(),
      currency: 'IDR',
    },
  };
}
