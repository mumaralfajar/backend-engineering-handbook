import { Injectable } from '@nestjs/common';

export interface CustomerRecord {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  phone: string;
  anonymized: boolean;
}

@Injectable()
export class PrivacyService {
  private readonly customers = new Map<string, CustomerRecord>([
    [
      'cust-1',
      {
        id: 'cust-1',
        tenantId: 'salon-melati',
        name: 'Siti Aminah',
        email: 'siti.aminah@contoh.test',
        phone: '081234567890',
        anonymized: false,
      },
    ],
  ]);

  maskEmail(email: string): string {
    const [local, domain] = email.split('@');
    if (!local || !domain) return '***';
    return `${local.slice(0, 2)}***@${domain}`;
  }

  maskPhone(phone: string): string {
    if (phone.length < 4) return '****';
    return `${phone.slice(0, 4)}****${phone.slice(-2)}`;
  }

  exportCustomer(customerId: string): CustomerRecord | undefined {
    const rec = this.customers.get(customerId);
    return rec ? { ...rec } : undefined;
  }

  anonymizeCustomer(customerId: string): CustomerRecord | undefined {
    const rec = this.customers.get(customerId);
    if (!rec) return undefined;
    rec.name = 'Pelanggan Terhapus';
    rec.email = `deleted-${rec.id}@anonim.antrerapi.test`;
    rec.phone = '0000000000';
    rec.anonymized = true;
    return { ...rec };
  }
}
