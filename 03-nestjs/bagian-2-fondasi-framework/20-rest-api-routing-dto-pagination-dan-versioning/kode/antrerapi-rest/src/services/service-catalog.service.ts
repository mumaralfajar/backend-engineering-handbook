// File: antrerapi-rest/src/services/service-catalog.service.ts
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type {
  BookingServiceEntity,
  CreateServiceBody,
  CursorPageDto,
  OffsetPageDto,
  TenantSlug,
  TenantTimeZone,
} from './service.types.js';

export const CLOCK_TOKEN = Symbol('CLOCK_TOKEN');

export interface Clock {
  nowIso(): string;
}

export const SYSTEM_CLOCK: Clock = {
  nowIso: () => new Date().toISOString(),
};

const TENANT_TIMEZONES: Record<TenantSlug, TenantTimeZone> = {
  'salon-melati': 'Asia/Jakarta',
  'studio-senja': 'Asia/Makassar',
};

const ALLOWED_SORTS = new Set([
  'id:asc',
  'id:desc',
  'price:asc',
  'price:desc',
  'duration:asc',
  'duration:desc',
]);

const SEED_SERVICES: readonly BookingServiceEntity[] = [
  {
    id: 'svc-001',
    tenant: 'salon-melati',
    timeZone: 'Asia/Jakarta',
    code: 'CUT-BASIC',
    name: 'Potong Rambut Reguler',
    category: 'hair',
    durationMinutes: 45,
    priceIdr: 85000n,
    internalMarginBps: 2400,
    createdAtUtc: '2026-01-05T02:00:00.000Z',
  },
  {
    id: 'svc-002',
    tenant: 'salon-melati',
    timeZone: 'Asia/Jakarta',
    code: 'COLOR-FULL',
    name: 'Pewarnaan Rambut Penuh',
    category: 'hair',
    durationMinutes: 120,
    priceIdr: 350000n,
    internalMarginBps: 3100,
    createdAtUtc: '2026-01-05T02:15:00.000Z',
  },
  {
    id: 'svc-003',
    tenant: 'salon-melati',
    timeZone: 'Asia/Jakarta',
    code: 'SPA-CREAM',
    name: 'Creambath Aromaterapi',
    category: 'spa',
    durationMinutes: 60,
    priceIdr: 145000n,
    internalMarginBps: 2600,
    createdAtUtc: '2026-01-06T03:00:00.000Z',
  },
  {
    id: 'svc-004',
    tenant: 'studio-senja',
    timeZone: 'Asia/Makassar',
    code: 'BROW-SHAPE',
    name: 'Rapikan Alis Presisi',
    category: 'beauty',
    durationMinutes: 30,
    priceIdr: 95000n,
    internalMarginBps: 2200,
    createdAtUtc: '2026-01-07T01:00:00.000Z',
  },
  {
    id: 'svc-005',
    tenant: 'studio-senja',
    timeZone: 'Asia/Makassar',
    code: 'LASH-LIFT',
    name: 'Lash Lift Keratin',
    category: 'beauty',
    durationMinutes: 75,
    priceIdr: 225000n,
    internalMarginBps: 2900,
    createdAtUtc: '2026-01-08T01:30:00.000Z',
  },
  {
    id: 'svc-006',
    tenant: 'salon-melati',
    timeZone: 'Asia/Jakarta',
    code: 'NAIL-GEL',
    name: 'Manicure Gel Polish',
    category: 'nail',
    durationMinutes: 60,
    priceIdr: 165000n,
    internalMarginBps: 2500,
    createdAtUtc: '2026-01-09T04:00:00.000Z',
  },
  {
    id: 'svc-007',
    tenant: 'studio-senja',
    timeZone: 'Asia/Makassar',
    code: 'FACIAL-GLOW',
    name: 'Facial Hidrasi Mendalam',
    category: 'spa',
    durationMinutes: 90,
    priceIdr: 275000n,
    internalMarginBps: 2800,
    createdAtUtc: '2026-01-10T05:00:00.000Z',
  },
  {
    id: 'svc-008',
    tenant: 'salon-melati',
    timeZone: 'Asia/Jakarta',
    code: 'STYLING-EVENT',
    name: 'Styling Acara Resmi',
    category: 'hair',
    durationMinutes: 50,
    priceIdr: 190000n,
    internalMarginBps: 2700,
    createdAtUtc: '2026-01-11T06:00:00.000Z',
  },
];

export interface OffsetQueryOptions {
  page?: number;
  size?: number;
  tenant?: string;
  category?: string;
  sort?: string;
}

export interface CursorQueryOptions {
  after?: string;
  size?: number;
  tenant?: string;
  category?: string;
}

@Injectable()
export class ServiceCatalogService {
  private readonly clock: Clock;
  private readonly items: BookingServiceEntity[];
  private sequence: number;

  constructor(@Optional() @Inject(CLOCK_TOKEN) clock?: Clock) {
    this.clock = clock ?? SYSTEM_CLOCK;
    this.items = SEED_SERVICES.map((item) => ({ ...item }));
    this.sequence = SEED_SERVICES.length;
  }

  queryOffset(
    options: OffsetQueryOptions = {},
  ): OffsetPageDto<BookingServiceEntity> {
    const page = options.page ?? 1;
    const size = options.size ?? 4;
    const sort = options.sort ?? 'id:asc';

    if (!Number.isInteger(page) || page < 1) {
      throw new BadRequestException('Parameter page minimal 1.');
    }
    if (!Number.isInteger(size) || size < 1 || size > 50) {
      throw new BadRequestException('Parameter size harus di antara 1 dan 50.');
    }
    if (!ALLOWED_SORTS.has(sort)) {
      throw new BadRequestException(
        `Nilai sort '${sort}' tidak diizinkan.`,
      );
    }

    const filtered = this.filterItems(options.tenant, options.category);
    const sorted = [...filtered].sort((a, b) => compareBySort(a, b, sort));
    const totalItems = sorted.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / size));
    const start = (page - 1) * size;

    return {
      items: sorted.slice(start, start + size),
      page,
      size,
      totalItems,
      totalPages,
      sort,
    };
  }

  queryCursor(
    options: CursorQueryOptions = {},
  ): CursorPageDto<BookingServiceEntity> {
    const size = options.size ?? 3;
    if (!Number.isInteger(size) || size < 1 || size > 50) {
      throw new BadRequestException('Parameter size harus di antara 1 dan 50.');
    }

    const afterId = options.after ? decodeCursor(options.after) : null;
    const ordered = this.filterItems(options.tenant, options.category).sort(
      (a, b) => a.id.localeCompare(b.id),
    );

    const eligible =
      afterId === null
        ? ordered
        : ordered.filter((item) => item.id.localeCompare(afterId) > 0);

    // Teknik limit + 1 mendeteksi halaman berikutnya tanpa COUNT(*).
    const windowRows = eligible.slice(0, size + 1);
    const hasMore = windowRows.length > size;
    const pageItems = windowRows.slice(0, size);
    const nextCursor =
      hasMore && pageItems.length > 0
        ? encodeCursor(pageItems[pageItems.length - 1].id)
        : null;

    return {
      items: pageItems,
      nextCursor,
      hasMore,
      size,
    };
  }

  findById(id: string): BookingServiceEntity {
    const found = this.items.find((item) => item.id === id);
    if (!found) {
      throw new NotFoundException(`Layanan '${id}' tidak ditemukan.`);
    }
    return found;
  }

  create(body: CreateServiceBody): BookingServiceEntity {
    const tenant = parseTenantSlug(body.tenant);
    const code = requireText(body.code, 'code').toUpperCase();
    const name = requireText(body.name, 'name');
    const category = requireText(body.category, 'category').toLowerCase();
    const durationMinutes = parsePositiveInt(
      body.durationMinutes,
      'durationMinutes',
    );
    const priceIdr = parsePositiveBigInt(body.priceIdr, 'priceIdr');

    const duplicate = this.items.some(
      (item) => item.tenant === tenant && item.code === code,
    );
    if (duplicate) {
      throw new ConflictException(
        `Kode layanan '${code}' sudah ada di tenant '${tenant}'.`,
      );
    }

    this.sequence += 1;
    const created: BookingServiceEntity = {
      id: `svc-${String(this.sequence).padStart(3, '0')}`,
      tenant,
      timeZone: TENANT_TIMEZONES[tenant],
      code,
      name,
      category,
      durationMinutes,
      priceIdr,
      // Field internal ditentukan server; payload client tidak boleh menimpanya.
      internalMarginBps: 2500,
      createdAtUtc: this.clock.nowIso(),
    };

    this.items.push(created);
    return created;
  }

  private filterItems(
    tenant?: string,
    category?: string,
  ): BookingServiceEntity[] {
    return this.items.filter((item) => {
      if (tenant && item.tenant !== tenant) {
        return false;
      }
      if (category && item.category !== category) {
        return false;
      }
      return true;
    });
  }
}

function compareBySort(
  a: BookingServiceEntity,
  b: BookingServiceEntity,
  sort: string,
): number {
  switch (sort) {
    case 'id:asc':
      return a.id.localeCompare(b.id);
    case 'id:desc':
      return b.id.localeCompare(a.id);
    case 'price:asc':
      return a.priceIdr < b.priceIdr
        ? -1
        : a.priceIdr > b.priceIdr
          ? 1
          : a.id.localeCompare(b.id);
    case 'price:desc':
      return b.priceIdr < a.priceIdr
        ? -1
        : b.priceIdr > a.priceIdr
          ? 1
          : a.id.localeCompare(b.id);
    case 'duration:asc':
      return a.durationMinutes - b.durationMinutes || a.id.localeCompare(b.id);
    case 'duration:desc':
      return b.durationMinutes - a.durationMinutes || a.id.localeCompare(b.id);
    default:
      return a.id.localeCompare(b.id);
  }
}

function encodeCursor(id: string): string {
  return Buffer.from(`id:${id}`, 'utf8').toString('base64url');
}

function decodeCursor(cursor: string): string {
  const raw = Buffer.from(cursor, 'base64url').toString('utf8');
  if (
    !raw.startsWith('id:') ||
    raw.length <= 3 ||
    Buffer.from(raw, 'utf8').toString('base64url') !== cursor
  ) {
    throw new BadRequestException('Format cursor tidak valid.');
  }
  return raw.slice(3);
}

function parseTenantSlug(value: unknown): TenantSlug {
  if (value === 'salon-melati' || value === 'studio-senja') {
    return value;
  }
  throw new BadRequestException(
    "Field tenant wajib bernilai 'salon-melati' atau 'studio-senja'.",
  );
}

function requireText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new BadRequestException(`Field ${field} wajib berupa teks.`);
  }
  return value.trim();
}

function parsePositiveInt(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new BadRequestException(
      `Field ${field} wajib bilangan bulat positif.`,
    );
  }
  return value;
}

function parsePositiveBigInt(value: unknown, field: string): bigint {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new BadRequestException(
      `Field ${field} wajib string angka rupiah bulat positif.`,
    );
  }
  return BigInt(value);
}
