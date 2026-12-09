// File: antrerapi-data/test/availability.spec.ts
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AvailabilityDto } from '../src/availability/availability.service.js';
import { computeSlots, type SlotInput } from '../src/availability/slots.js';
import { startTestApp, type TestApp } from './test-app.js';

// Acceptance criteria capstone M1: Makassar, 09.00-17.00, layanan 45 menit + jeda 15 menit.
const base: SlotInput = {
  date: '2026-12-10',
  timeZone: 'Asia/Makassar',
  workStartMinute: 540,
  workEndMinute: 1020,
  durationMinutes: 45,
  bufferMinutes: 15,
  now: new Date('2026-12-08T02:00:00.000Z'),
  busy: [],
};

describe('computeSlots', () => {
  it('slot pertama 09.00 dan terakhir 16.15 waktu lokal', () => {
    const slots = computeSlots(base);
    expect(slots[0]).toBe('2026-12-10T09:00:00+08:00');
    expect(slots.at(-1)).toBe('2026-12-10T16:15:00+08:00');
    expect(slots).toHaveLength(30);
  });

  it('booking yang bersambungan tidak bentrok, yang tumpang tindih dibuang', () => {
    // Terpakai 10.00-11.00 WITA.
    const slots = computeSlots({
      ...base,
      busy: [
        {
          startsAt: new Date('2026-12-10T02:00:00.000Z'),
          blockedUntil: new Date('2026-12-10T03:00:00.000Z'),
        },
      ],
    });
    expect(slots).toContain('2026-12-10T09:00:00+08:00');
    expect(slots).not.toContain('2026-12-10T09:15:00+08:00');
    expect(slots).not.toContain('2026-12-10T10:45:00+08:00');
    expect(slots).toContain('2026-12-10T11:00:00+08:00');
  });

  it('lead time 60 menit membuang slot yang terlalu dekat', () => {
    // Sekarang 10.00 WITA pada hari yang sama.
    const slots = computeSlots({ ...base, now: new Date('2026-12-10T02:00:00.000Z') });
    expect(slots[0]).toBe('2026-12-10T11:00:00+08:00');
  });
});

describe('GET availability', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await startTestApp('m24_nest_avail');
  });

  afterAll(async () => {
    await t?.close();
  });

  const url = (slug: string, query: string) => `/api/v1/tenants/${slug}/availability?${query}`;
  const get = async (slug: string, query: string): Promise<AvailabilityDto> =>
    (await request(t.app.getHttpServer()).get(url(slug, query)).expect(200)).body as AvailabilityDto;

  it('hanya staf yang mampu, dengan slot yang menghindari booking aktif', async () => {
    const result = await get('salon-melati', 'serviceCode=creambath&date=2026-12-10');
    expect(result.staff.map((member) => member.displayName)).toEqual([
      'Ayu Lestari',
      'Citra Handayani',
    ]);
    const [ayu, citra] = result.staff;
    // Ayu: 09.00-10.00 dan 13.00-14.15 terpakai (termasuk jeda). Creambath butuh 75 menit.
    expect(ayu?.slots[0]).toBe('2026-12-10T10:00:00+07:00');
    expect(ayu?.slots).toContain('2026-12-10T11:45:00+07:00');
    expect(ayu?.slots).not.toContain('2026-12-10T12:00:00+07:00');
    expect(ayu?.slots).toContain('2026-12-10T14:15:00+07:00');
    // Booking Citra berstatus CANCELLED, jadi tidak memblokir.
    expect(citra?.slots[0]).toBe('2026-12-10T09:00:00+07:00');
    expect(citra?.slots.at(-1)).toBe('2026-12-10T16:00:00+07:00');
  });

  it('booking yang mulai kemarin dan masih memblokir pagi ini ikut terbaca', async () => {
    const template = await t.prisma.booking.findFirstOrThrow({ where: { code: 'SM-0004' } });
    // 11 Desember: mulai 00.30 WIB hari itu dikurangi 9 jam = 15.30 WIB tanggal 10.
    await t.prisma.booking.update({
      where: { id: template.id },
      data: {
        status: 'CONFIRMED',
        startsAt: new Date('2026-12-10T17:30:00.000Z'),
        endsAt: new Date('2026-12-11T01:30:00.000Z'),
        blockedUntil: new Date('2026-12-11T03:00:00.000Z'),
      },
    });
    const result = await get('salon-melati', 'serviceCode=CREAMBATH&date=2026-12-11');
    expect(result.staff[1]?.slots[0]).toBe('2026-12-11T10:00:00+07:00');

    await t.prisma.booking.update({
      where: { id: template.id },
      data: {
        startsAt: new Date('2026-12-10T16:30:00.000Z'),
        endsAt: new Date('2026-12-11T00:30:00.000Z'),
        blockedUntil: new Date('2026-12-11T02:30:00.000Z'),
      },
    });
    const crossing = await get('salon-melati', 'serviceCode=CREAMBATH&date=2026-12-11');
    expect(crossing.staff[1]?.slots[0]).toBe('2026-12-11T09:30:00+07:00');
  });

  it('CHECK constraint menolak blok lebih dari 10 jam yang diandalkan batas bawah', async () => {
    await expect(
      t.prisma.booking.updateMany({
        where: { code: 'SM-0001' },
        data: { blockedUntil: new Date('2026-12-10T12:00:01.000Z') },
      }),
    ).rejects.toThrow(/bookings_max_block_check/);
  });

  it('di luar jendela booking (lampau atau lebih dari 60 hari) daftar kosong', async () => {
    expect((await get('salon-melati', 'serviceCode=CREAMBATH&date=2026-12-07')).staff).toEqual([]);
    expect((await get('salon-melati', 'serviceCode=CREAMBATH&date=2027-02-06')).staff).toHaveLength(2);
    expect((await get('salon-melati', 'serviceCode=CREAMBATH&date=2027-02-07')).staff).toEqual([]);
  });

  it('input tidak sah 400, layanan tenant lain 404', async () => {
    const server = t.app.getHttpServer();
    for (const query of [
      '',
      'serviceCode=CREAMBATH',
      'serviceCode=CREAMBATH&date=besok',
      'serviceCode=CREAMBATH&date=2026-12-32',
      'serviceCode=CREAMBATH&date=2026-12-10T10:00:00Z',
      'serviceCode=%00&date=2026-12-10',
      `serviceCode=${'a'.repeat(33)}&date=2026-12-10`,
    ]) {
      await request(server).get(url('salon-melati', query)).expect(400);
    }
    await request(server)
      .get(url('salon-melati', 'serviceCode=SCALING&date=2026-12-10'))
      .expect(404);
  });
});
