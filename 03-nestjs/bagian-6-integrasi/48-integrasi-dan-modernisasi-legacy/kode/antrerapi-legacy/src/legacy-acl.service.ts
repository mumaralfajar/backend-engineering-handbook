import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';

export interface LegacyBookingPayload {
  kode_booking: string;
  slug_usaha: string;
  nominal_rp: string;
  tgl_jam: string; // DD/MM/YYYY HH:mm dalam WIB (+07:00)
  kode_status: 0 | 1 | 9;
}

export interface DomainBooking {
  bookingCode: string;
  tenantSlug: string;
  amountIdr: number;
  startsAtUtc: string;
  status: 'PENDING' | 'CONFIRMED' | 'CANCELLED';
}

export type BreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

@Injectable()
export class LegacyAclService {
  private readonly migratedTenants = new Set<string>(['salon-melati']);
  private globalKillSwitch = false;
  private breakerState: BreakerState = 'CLOSED';
  private consecutiveFailures = 0;
  private openedAtMs = 0;

  toDomain(legacy: LegacyBookingPayload): DomainBooking {
    const cleanDigits = legacy.nominal_rp.replace(/[^0-9]/g, '');
    if (!cleanDigits) {
      throw new BadRequestException('Format nominal_rp tidak valid');
    }
    const amountIdr = Number.parseInt(cleanDigits, 10);

    const match = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/.exec(legacy.tgl_jam);
    if (!match) {
      throw new BadRequestException('Format tgl_jam harus DD/MM/YYYY HH:mm');
    }
    const [, dd, mm, yyyy, hh, min] = match;
    const isoWib = `${yyyy}-${mm}-${dd}T${hh}:${min}:00+07:00`;
    const startsAtUtc = new Date(isoWib).toISOString();

    const statusMap: Record<LegacyBookingPayload['kode_status'], DomainBooking['status']> = {
      0: 'PENDING',
      1: 'CONFIRMED',
      9: 'CANCELLED',
    };

    return {
      bookingCode: legacy.kode_booking,
      tenantSlug: legacy.slug_usaha,
      amountIdr,
      startsAtUtc,
      status: statusMap[legacy.kode_status],
    };
  }

  toLegacyResponse(domain: DomainBooking): LegacyBookingPayload {
    const d = new Date(domain.startsAtUtc);
    const wibMs = d.getTime() + 7 * 60 * 60 * 1000;
    const wib = new Date(wibMs);
    const pad = (n: number) => String(n).padStart(2, '0');
    const tgl_jam = `${pad(wib.getUTCDate())}/${pad(wib.getUTCMonth() + 1)}/${wib.getUTCFullYear()} ${pad(wib.getUTCHours())}:${pad(wib.getUTCMinutes())}`;
    const formatted = domain.amountIdr.toLocaleString('id-ID');
    const reverseStatus: Record<DomainBooking['status'], 0 | 1 | 9> = {
      PENDING: 0,
      CONFIRMED: 1,
      CANCELLED: 9,
    };

    return {
      kode_booking: domain.bookingCode,
      slug_usaha: domain.tenantSlug,
      nominal_rp: `Rp ${formatted}`,
      tgl_jam,
      kode_status: reverseStatus[domain.status],
    };
  }

  setGlobalKillSwitch(enabled: boolean): void {
    this.globalKillSwitch = enabled;
  }

  routeTarget(tenantSlug: string): 'nestjs-acl' | 'express-legacy' {
    if (this.globalKillSwitch) return 'express-legacy';
    return this.migratedTenants.has(tenantSlug) ? 'nestjs-acl' : 'express-legacy';
  }

  checkParity(legacyOutput: Record<string, unknown>, newOutput: Record<string, unknown>): string[] {
    const diffs: string[] = [];
    for (const key of Object.keys(legacyOutput)) {
      if (legacyOutput[key] !== newOutput[key]) {
        diffs.push(key);
      }
    }
    return diffs;
  }

  async callFlakyVendor<T>(
    operation: () => Promise<T>,
    options: { idempotent: boolean; maxRetries: number; nowMs?: number; cooldownMs?: number },
  ): Promise<T> {
    const now = options.nowMs ?? Date.now();
    const cooldown = options.cooldownMs ?? 10_000;

    if (this.breakerState === 'OPEN') {
      if (now - this.openedAtMs < cooldown) {
        throw new ServiceUnavailableException('Circuit breaker OPEN untuk vendor legacy');
      }
      this.breakerState = 'HALF_OPEN';
    }

    const attempts = options.idempotent ? options.maxRetries + 1 : 1;
    let lastError: unknown;

    for (let i = 0; i < attempts; i++) {
      try {
        const res = await operation();
        this.breakerState = 'CLOSED';
        this.consecutiveFailures = 0;
        return res;
      } catch (err) {
        lastError = err;
        this.consecutiveFailures++;
        if (this.consecutiveFailures >= 3) {
          this.breakerState = 'OPEN';
          this.openedAtMs = now;
        }
      }
    }

    throw lastError;
  }

  getBreakerState(): BreakerState {
    return this.breakerState;
  }
}
