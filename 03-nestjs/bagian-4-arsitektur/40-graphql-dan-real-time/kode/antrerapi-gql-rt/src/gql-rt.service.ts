import { Injectable, UnauthorizedException } from '@nestjs/common';

export interface DashboardBookingRow {
  id: string;
  staffName: string;
  serviceName: string;
  customerName: string;
}

@Injectable()
export class GqlRtService {
  private readonly roomSubscribers = new Map<string, { instanceId: string; tenantId: string; received: string[] }>();

  async queryDashboardWithDataLoader(count = 50): Promise<{ rows: DashboardBookingRow[]; sqlQueryCount: number }> {
    let sqlQueryCount = 0;

    sqlQueryCount += 1;
    const bookings = Array.from({ length: count }, (_, i) => ({
      id: `bk-${i + 1}`,
      staffId: `stf-${(i % 5) + 1}`,
      serviceId: `srv-${(i % 3) + 1}`,
      customerId: `cust-${(i % 10) + 1}`,
    }));

    const loadBatch = async (ids: string[], prefix: string): Promise<Map<string, string>> => {
      sqlQueryCount += 1;
      const unique = [...new Set(ids)];
      return new Map(unique.map((id) => [id, `${prefix}:${id}`]));
    };

    const [staffMap, serviceMap, customerMap] = await Promise.all([
      loadBatch(bookings.map((b) => b.staffId), 'Staff'),
      loadBatch(bookings.map((b) => b.serviceId), 'Service'),
      loadBatch(bookings.map((b) => b.customerId), 'Customer'),
    ]);

    const rows = bookings.map((b) => ({
      id: b.id,
      staffName: staffMap.get(b.staffId)!,
      serviceName: serviceMap.get(b.serviceId)!,
      customerName: customerMap.get(b.customerId)!,
    }));

    return { rows, sqlQueryCount };
  }

  connectSocket(clientId: string, instanceId: string, accessToken: string | undefined): { room: string } {
    if (!accessToken || !accessToken.startsWith('token:')) {
      throw new UnauthorizedException('Koneksi WebSocket wajib membawa access token');
    }
    const tenantId = accessToken.slice('token:'.length);
    this.roomSubscribers.set(clientId, { instanceId, tenantId, received: [] });
    return { room: `tenant:${tenantId}` };
  }

  broadcastToTenantRoom(tenantId: string, payload: string): { deliveredClients: number } {
    let deliveredClients = 0;
    for (const sub of this.roomSubscribers.values()) {
      if (sub.tenantId === tenantId) {
        sub.received.push(payload);
        deliveredClients += 1;
      }
    }
    return { deliveredClients };
  }

  getClientMessages(clientId: string): string[] {
    return [...(this.roomSubscribers.get(clientId)?.received ?? [])];
  }
}
