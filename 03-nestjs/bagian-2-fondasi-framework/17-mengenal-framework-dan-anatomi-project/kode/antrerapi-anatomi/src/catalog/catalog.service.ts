// File: antrerapi-anatomi/src/catalog/catalog.service.ts
import { Injectable } from '@nestjs/common';

export interface SalonServiceItem {
  readonly id: string;
  readonly tenantSlug: string;
  readonly name: string;
  readonly durationMinutes: number;
  readonly bufferMinutes: number;
  readonly priceIdr: bigint;
}

export interface SalonServiceDto {
  readonly id: string;
  readonly tenantSlug: string;
  readonly name: string;
  readonly durationMinutes: number;
  readonly bufferMinutes: number;
  readonly priceIdr: string;
}

@Injectable()
export class CatalogService {
  private readonly items: readonly SalonServiceItem[] = [
    {
      id: 'srv-potong-cuci',
      tenantSlug: 'salon-melati',
      name: 'Potong & Cuci Rambut',
      durationMinutes: 45,
      bufferMinutes: 15,
      priceIdr: 85_000n,
    },
    {
      id: 'srv-studio-potret',
      tenantSlug: 'studio-senja',
      name: 'Sesi Foto Studio 60 Menit',
      durationMinutes: 60,
      bufferMinutes: 15,
      priceIdr: 250_000n,
    },
  ];

  listAll(): readonly SalonServiceDto[] {
    return this.items.map((item) => this.toDto(item));
  }

  findById(id: string): SalonServiceDto | undefined {
    const found = this.items.find((item) => item.id === id);
    return found ? this.toDto(found) : undefined;
  }

  private toDto(item: SalonServiceItem): SalonServiceDto {
    // JSON.stringify menolak bigint secara bawaan, sehingga nominal rupiah utuh diserialisasi eksplisit.
    return {
      id: item.id,
      tenantSlug: item.tenantSlug,
      name: item.name,
      durationMinutes: item.durationMinutes,
      bufferMinutes: item.bufferMinutes,
      priceIdr: item.priceIdr.toString(),
    };
  }
}
