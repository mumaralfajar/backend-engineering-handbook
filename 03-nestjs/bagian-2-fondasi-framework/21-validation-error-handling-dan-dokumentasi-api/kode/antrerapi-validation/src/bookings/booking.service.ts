// File: antrerapi-validation/src/bookings/booking.service.ts
import { HttpStatus, Inject, Injectable, Optional } from '@nestjs/common';
import { DomainProblemException } from '../errors/problem-details.js';
import {
  CLOCK_TOKEN,
  type Clock,
  SYSTEM_CLOCK,
} from '../errors/problem-details.filter.js';
import type { CreateBookingInput, TenantSlug } from './booking.schemas.js';

export interface BookingDto {
  id: string;
  tenant: TenantSlug;
  timeZone: 'Asia/Jakarta' | 'Asia/Makassar';
  customerName: string;
  serviceCode: string;
  startIso: string;
  endIso: string;
  priceIdr: string;
  createdAtUtc: string;
}

interface BookingEntity extends Omit<BookingDto, 'priceIdr'> {
  priceIdr: bigint;
}

const TENANT_TIMEZONES: Record<TenantSlug, 'Asia/Jakarta' | 'Asia/Makassar'> = {
  'salon-melati': 'Asia/Jakarta',
  'studio-senja': 'Asia/Makassar',
};

@Injectable()
export class BookingService {
  private readonly clock: Clock;
  private readonly bookings: BookingEntity[] = [
    {
      id: 'BKG-2026-001',
      tenant: 'salon-melati',
      timeZone: 'Asia/Jakarta',
      customerName: 'Nadia Kartika',
      serviceCode: 'CUT-BASIC',
      startIso: '2026-05-01T10:00:00+07:00',
      endIso: '2026-05-01T11:00:00+07:00',
      priceIdr: 85000n,
      createdAtUtc: '2026-04-20T03:00:00.000Z',
    },
  ];
  private sequence = 1;

  constructor(@Optional() @Inject(CLOCK_TOKEN) clock?: Clock) {
    this.clock = clock ?? SYSTEM_CLOCK;
  }

  list(tenant?: TenantSlug): BookingDto[] {
    return this.bookings
      .filter((item) => !tenant || item.tenant === tenant)
      .map(toBookingDto);
  }

  findOne(id: string): BookingDto {
    const found = this.bookings.find((item) => item.id === id);
    if (!found) {
      throw new DomainProblemException(
        HttpStatus.NOT_FOUND,
        'BOOKING_NOT_FOUND',
        `Booking '${id}' tidak ditemukan.`,
      );
    }
    return toBookingDto(found);
  }

  create(input: CreateBookingInput): BookingDto {
    const durationMinutes =
      (Date.parse(input.endIso) - Date.parse(input.startIso)) / 60000;
    if (durationMinutes > 240) {
      throw new DomainProblemException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'SLOT_DURATION_EXCEEDED',
        'Durasi satu sesi booking tidak boleh melebihi 240 menit.',
      );
    }

    const startMs = Date.parse(input.startIso);
    const endMs = Date.parse(input.endIso);
    const conflict = this.bookings.some(
      (b) =>
        b.tenant === input.tenant &&
        Date.parse(b.startIso) < endMs &&
        startMs < Date.parse(b.endIso),
    );
    if (conflict) {
      throw new DomainProblemException(
        HttpStatus.CONFLICT,
        'SLOT_CONFLICT',
        `Slot waktu pada tenant '${input.tenant}' bertabrakan dengan booking lain.`,
      );
    }

    this.sequence += 1;
    const entity: BookingEntity = {
      id: `BKG-2026-${String(this.sequence).padStart(3, '0')}`,
      tenant: input.tenant,
      timeZone: TENANT_TIMEZONES[input.tenant],
      customerName: input.customerName,
      serviceCode: input.serviceCode,
      startIso: input.startIso,
      endIso: input.endIso,
      priceIdr: BigInt(input.priceIdr),
      createdAtUtc: this.clock.nowIso(),
    };

    this.bookings.push(entity);
    return toBookingDto(entity);
  }
}

function toBookingDto(entity: BookingEntity): BookingDto {
  return {
    id: entity.id,
    tenant: entity.tenant,
    timeZone: entity.timeZone,
    customerName: entity.customerName,
    serviceCode: entity.serviceCode,
    startIso: entity.startIso,
    endIso: entity.endIso,
    priceIdr: entity.priceIdr.toString(),
    createdAtUtc: entity.createdAtUtc,
  };
}
