import { ForbiddenException } from '@nestjs/common';
import type { Pool, PoolClient } from 'pg';
import type { TenantContextService } from './tenant-context.service.js';

export interface MtBookingRow {
  id: string;
  tenant_id: string;
  customer_name: string;
}

/**
 * Adapter PostgreSQL RLS nyata berbasis AsyncLocalStorage + transaction-local set_config.
 * Setiap transaksi wajib berjalan dengan role aplikasi NOBYPASSRLS agar policy RLS ditegakkan oleh database.
 */
export class PgMultiTenantRepository {
  constructor(
    private readonly pool: Pool,
    private readonly tenantContext: TenantContextService,
  ) {}

  private async withTenantTx<T>(fn: (client: PoolClient, tenantId: string) => Promise<T>): Promise<T> {
    const ctx = this.tenantContext.getCurrentTenant();
    if (!ctx?.tenantId) {
      throw new ForbiddenException('Tenant context kosong: set_config RLS dibatalkan');
    }

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [ctx.tenantId]);
      const result = await fn(client, ctx.tenantId);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async insertBooking(id: string, customerName: string): Promise<MtBookingRow> {
    return this.withTenantTx(async (client, tenantId) => {
      const res = await client.query<MtBookingRow>(
        'INSERT INTO mt_bookings (id, tenant_id, customer_name) VALUES ($1, $2, $3) RETURNING id, tenant_id, customer_name',
        [id, tenantId, customerName],
      );
      return res.rows[0]!;
    });
  }

  async listBookings(): Promise<MtBookingRow[]> {
    return this.withTenantTx(async (client) => {
      const res = await client.query<MtBookingRow>(
        'SELECT id, tenant_id, customer_name FROM mt_bookings ORDER BY id ASC',
      );
      return res.rows;
    });
  }
}
