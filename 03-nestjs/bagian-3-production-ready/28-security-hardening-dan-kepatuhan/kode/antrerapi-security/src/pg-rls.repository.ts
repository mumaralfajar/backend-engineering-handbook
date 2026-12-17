import type { Pool } from 'pg';

export interface RlsBookingRow {
  id: string;
  tenant_id: string;
  customer_name: string;
  status: string;
}

export class PgRlsRepository {
  constructor(private readonly pool: Pool) {}

  async listBookingsForTenant(tenantId: string): Promise<RlsBookingRow[]> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // SET LOCAL (is_local = true) memastikan konteks tenant otomatis hilang saat COMMIT/ROLLBACK
      // sehingga koneksi di pool aman dipakai ulang oleh tenant lain.
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
      const result = await client.query<RlsBookingRow>(
        'SELECT id, tenant_id, customer_name, status FROM booking ORDER BY id',
      );
      await client.query('COMMIT');
      return result.rows;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async listBookingsWithoutTenantContext(): Promise<RlsBookingRow[]> {
    const client = await this.pool.connect();
    try {
      const result = await client.query<RlsBookingRow>(
        'SELECT id, tenant_id, customer_name, status FROM booking ORDER BY id',
      );
      return result.rows;
    } finally {
      client.release();
    }
  }

  async appendAuditEntry(id: string, tenantId: string, actorId: string, action: string): Promise<void> {
    await this.pool.query(
      'INSERT INTO audit_entry (id, tenant_id, actor_id, action) VALUES ($1, $2, $3, $4)',
      [id, tenantId, actorId, action],
    );
  }
}
