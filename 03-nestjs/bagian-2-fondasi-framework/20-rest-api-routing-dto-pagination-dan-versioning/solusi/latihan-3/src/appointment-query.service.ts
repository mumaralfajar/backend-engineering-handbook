import { BadRequestException, Injectable } from '@nestjs/common';

export interface AppointmentItem {
  id: string;
  tenant: 'salon-melati' | 'studio-senja';
  scheduledAtUtc: string;
  totalIdr: bigint;
}

const ALLOWED_SORTS = new Set(['id:asc', 'id:desc', 'total:asc', 'total:desc']);

@Injectable()
export class AppointmentQueryService {
  private readonly rows: AppointmentItem[] = [
    {
      id: 'apt-001',
      tenant: 'salon-melati',
      scheduledAtUtc: '2026-04-01T02:00:00.000Z',
      totalIdr: 120000n,
    },
    {
      id: 'apt-002',
      tenant: 'salon-melati',
      scheduledAtUtc: '2026-04-01T03:00:00.000Z',
      totalIdr: 250000n,
    },
    {
      id: 'apt-003',
      tenant: 'salon-melati',
      scheduledAtUtc: '2026-04-01T04:00:00.000Z',
      totalIdr: 95000n,
    },
    {
      id: 'apt-004',
      tenant: 'salon-melati',
      scheduledAtUtc: '2026-04-01T05:00:00.000Z',
      totalIdr: 185000n,
    },
  ];

  listOffset(options: {
    tenant?: string;
    sort?: string;
    page?: number;
    size?: number;
  }): { items: AppointmentItem[]; totalItems: number } {
    const sort = options.sort ?? 'id:asc';
    const page = options.page ?? 1;
    const size = options.size ?? 2;

    if (!ALLOWED_SORTS.has(sort)) {
      throw new BadRequestException(`Sort '${sort}' tidak diizinkan.`);
    }

    const filtered = this.rows.filter(
      (row) => !options.tenant || row.tenant === options.tenant,
    );
    const sorted = [...filtered].sort((a, b) => compareRows(a, b, sort));
    const start = (page - 1) * size;

    return {
      items: sorted.slice(start, start + size),
      totalItems: sorted.length,
    };
  }

  listCursor(options: {
    tenant?: string;
    after?: string;
    size?: number;
  }): { items: AppointmentItem[]; nextCursor: string | null; hasMore: boolean } {
    const size = options.size ?? 2;
    const afterId = options.after ? decodeCursor(options.after) : null;

    const ordered = this.rows
      .filter((row) => !options.tenant || row.tenant === options.tenant)
      .sort((a, b) => a.id.localeCompare(b.id));

    const eligible =
      afterId === null
        ? ordered
        : ordered.filter((row) => row.id.localeCompare(afterId) > 0);

    const windowRows = eligible.slice(0, size + 1);
    const hasMore = windowRows.length > size;
    const items = windowRows.slice(0, size);
    const nextCursor =
      hasMore && items.length > 0
        ? Buffer.from(`id:${items[items.length - 1].id}`, 'utf8').toString(
            'base64url',
          )
        : null;

    return { items, nextCursor, hasMore };
  }
}

function compareRows(
  a: AppointmentItem,
  b: AppointmentItem,
  sort: string,
): number {
  switch (sort) {
    case 'id:desc':
      return b.id.localeCompare(a.id);
    case 'total:asc':
      return a.totalIdr < b.totalIdr ? -1 : a.totalIdr > b.totalIdr ? 1 : 0;
    case 'total:desc':
      return b.totalIdr < a.totalIdr ? -1 : b.totalIdr > a.totalIdr ? 1 : 0;
    default:
      return a.id.localeCompare(b.id);
  }
}

function decodeCursor(cursor: string): string {
  const decoded = Buffer.from(cursor, 'base64url').toString('utf8');
  if (
    !decoded.startsWith('id:') ||
    decoded.length <= 3 ||
    Buffer.from(decoded, 'utf8').toString('base64url') !== cursor
  ) {
    throw new BadRequestException('Cursor tidak valid.');
  }
  return decoded.slice(3);
}
