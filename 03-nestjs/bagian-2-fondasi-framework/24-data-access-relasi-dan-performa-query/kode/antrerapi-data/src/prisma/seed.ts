// File: antrerapi-data/src/prisma/seed.ts
import 'dotenv/config';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { type BookingStatus, PrismaClient, TenantPlan } from '../generated/prisma/client.js';
import { createPrismaPgConnection } from './prisma-pg-factory.js';

interface ServiceSeed {
  code: string;
  name: string;
  durationMinutes: number;
  bufferMinutes: number;
  priceIdr: bigint;
}

interface StaffSeed {
  displayName: string;
  workStartMinute: number;
  workEndMinute: number;
  serviceCodes: string[];
}

interface BookingSeed {
  code: string;
  staff: string;
  service: string;
  customerPhone: string;
  /** Waktu mulai dalam UTC. Jakarta adalah UTC+7. */
  startsAt: string;
  status: BookingStatus;
}

interface TenantSeed {
  slug: string;
  businessName: string;
  plan: TenantPlan;
  outlet: { code: string; name: string; address: string };
  services: ServiceSeed[];
  staff: StaffSeed[];
  customers: Array<{ name: string; phoneE164: string }>;
  bookings: BookingSeed[];
}

// Semua nama dan nomor di bawah fiktif.
const TENANTS: TenantSeed[] = [
  {
    slug: 'salon-melati',
    businessName: 'Salon Melati Nusantara',
    plan: TenantPlan.PRO,
    outlet: { code: 'KMG-01', name: 'Cabang Kemang', address: 'Jl. Contoh Kemang No. 12' },
    services: [
      { code: 'POTONG-RAMBUT', name: 'Potong & Cuci Rambut', durationMinutes: 45, bufferMinutes: 15, priceIdr: 75000n },
      { code: 'CREAMBATH', name: 'Creambath Lidah Buaya', durationMinutes: 60, bufferMinutes: 15, priceIdr: 120000n },
    ],
    staff: [
      { displayName: 'Ayu Lestari', workStartMinute: 540, workEndMinute: 1020, serviceCodes: ['POTONG-RAMBUT', 'CREAMBATH'] },
      { displayName: 'Bima Saputra', workStartMinute: 600, workEndMinute: 900, serviceCodes: ['POTONG-RAMBUT'] },
      { displayName: 'Citra Handayani', workStartMinute: 540, workEndMinute: 1020, serviceCodes: ['CREAMBATH'] },
    ],
    customers: [
      { name: 'Dina Contoh', phoneE164: '+628000000001' },
      { name: 'Eko Contoh', phoneE164: '+628000000002' },
      { name: 'Fitri Contoh', phoneE164: '+628000000003' },
    ],
    bookings: [
      { code: 'SM-0001', staff: 'Ayu Lestari', service: 'POTONG-RAMBUT', customerPhone: '+628000000001', startsAt: '2026-12-10T02:00:00.000Z', status: 'CONFIRMED' },
      { code: 'SM-0002', staff: 'Bima Saputra', service: 'POTONG-RAMBUT', customerPhone: '+628000000002', startsAt: '2026-12-10T03:00:00.000Z', status: 'CONFIRMED' },
      { code: 'SM-0003', staff: 'Ayu Lestari', service: 'CREAMBATH', customerPhone: '+628000000003', startsAt: '2026-12-10T06:00:00.000Z', status: 'PENDING_PAYMENT' },
      { code: 'SM-0004', staff: 'Citra Handayani', service: 'CREAMBATH', customerPhone: '+628000000001', startsAt: '2026-12-10T02:00:00.000Z', status: 'CANCELLED' },
      { code: 'SM-0005', staff: 'Ayu Lestari', service: 'POTONG-RAMBUT', customerPhone: '+628000000002', startsAt: '2026-12-09T02:00:00.000Z', status: 'COMPLETED' },
      { code: 'SM-0006', staff: 'Citra Handayani', service: 'CREAMBATH', customerPhone: '+628000000002', startsAt: '2026-12-09T02:00:00.000Z', status: 'COMPLETED' },
    ],
  },
  {
    slug: 'klinik-sehat',
    businessName: 'Klinik Gigi Sehat Bersama',
    plan: TenantPlan.ENTERPRISE,
    outlet: { code: 'BDG-01', name: 'Cabang Dago', address: 'Jl. Contoh Dago No. 88' },
    services: [
      { code: 'SCALING', name: 'Scaling & Pembersihan Karang', durationMinutes: 40, bufferMinutes: 20, priceIdr: 350000n },
    ],
    staff: [
      { displayName: 'Gita Maharani', workStartMinute: 540, workEndMinute: 960, serviceCodes: ['SCALING'] },
    ],
    customers: [{ name: 'Hadi Contoh', phoneE164: '+628000000001' }],
    bookings: [
      { code: 'KS-0001', staff: 'Gita Maharani', service: 'SCALING', customerPhone: '+628000000001', startsAt: '2026-12-10T02:00:00.000Z', status: 'CONFIRMED' },
    ],
  },
];

function required<T>(value: T | undefined, label: string): T {
  if (value === undefined) {
    throw new Error(`Data seed tidak konsisten: ${label}`);
  }
  return value;
}

async function seedTenant(prisma: PrismaClient, seed: TenantSeed): Promise<void> {
  const tenant = await prisma.tenant.upsert({
    where: { slug: seed.slug },
    update: { businessName: seed.businessName, plan: seed.plan },
    create: { slug: seed.slug, businessName: seed.businessName, plan: seed.plan },
  });
  const tenantId = tenant.id;

  await prisma.outlet.upsert({
    where: { tenantId_code: { tenantId, code: seed.outlet.code } },
    update: { name: seed.outlet.name, address: seed.outlet.address },
    create: { tenantId, ...seed.outlet },
  });

  const services = new Map<string, ServiceSeed & { id: string }>();
  for (const service of seed.services) {
    const row = await prisma.serviceItem.upsert({
      where: { tenantId_code: { tenantId, code: service.code } },
      update: service,
      create: { tenantId, ...service },
    });
    services.set(service.code, { ...service, id: row.id });
  }

  const staffIds = new Map<string, string>();
  for (const { serviceCodes, ...staff } of seed.staff) {
    const row = await prisma.staff.upsert({
      where: { tenantId_displayName: { tenantId, displayName: staff.displayName } },
      update: staff,
      create: { tenantId, ...staff },
    });
    staffIds.set(staff.displayName, row.id);
    for (const code of serviceCodes) {
      const serviceId = required(services.get(code), code).id;
      await prisma.staffService.upsert({
        where: { tenantId_staffId_serviceId: { tenantId, staffId: row.id, serviceId } },
        update: {},
        create: { tenantId, staffId: row.id, serviceId },
      });
    }
  }

  const customerIds = new Map<string, string>();
  for (const customer of seed.customers) {
    const row = await prisma.customer.upsert({
      where: { tenantId_phoneE164: { tenantId, phoneE164: customer.phoneE164 } },
      update: { name: customer.name },
      create: { tenantId, ...customer },
    });
    customerIds.set(customer.phoneE164, row.id);
  }

  for (const booking of seed.bookings) {
    const service = required(services.get(booking.service), booking.service);
    const startsAt = new Date(booking.startsAt);
    const endsAt = new Date(startsAt.getTime() + service.durationMinutes * 60_000);
    const data = {
      staffId: required(staffIds.get(booking.staff), booking.staff),
      serviceId: service.id,
      customerId: required(customerIds.get(booking.customerPhone), booking.customerPhone),
      status: booking.status,
      startsAt,
      endsAt,
      blockedUntil: new Date(endsAt.getTime() + service.bufferMinutes * 60_000),
      priceIdr: service.priceIdr,
    };
    await prisma.booking.upsert({
      where: { tenantId_code: { tenantId, code: booking.code } },
      update: data,
      create: { tenantId, code: booking.code, ...data },
    });
  }
}

export async function seedAntreRapi(prisma: PrismaClient): Promise<void> {
  for (const tenant of TENANTS) {
    await seedTenant(prisma, tenant);
  }
}

async function runCli(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString || connectionString.trim().length === 0) {
    throw new Error('DATABASE_URL wajib disetel sebelum menjalankan seed.');
  }
  const { pool, adapter } = createPrismaPgConnection(connectionString);
  const prisma = new PrismaClient({ adapter });
  try {
    await seedAntreRapi(prisma);
    console.log('Seed AntreRapi selesai.');
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runCli().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
