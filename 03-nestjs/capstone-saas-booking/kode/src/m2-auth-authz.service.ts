import {
  ForbiddenException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { M2_CLOCK, type M2ClockFn } from './m2-clock.token.js';

export type M2Role = 'OWNER' | 'ADMIN' | 'STAFF';

export interface M2Claims {
  sub: string;
  tenantId: string;
  role: M2Role;
  staffId?: string;
  exp: number;
}

interface RefreshNode {
  familyId: string;
  userId: string;
  tenantId: string;
  used: boolean;
  revoked: boolean;
  expiresAtMs: number;
}

@Injectable()
export class M2AuthAuthzService {
  private readonly jwtSecret = 'antrerapi-capstone-m2-secret';
  private readonly users = new Map<
    string,
    { id: string; email: string; passwordHash: string; memberships: Array<{ tenantId: string; role: M2Role; staffId?: string }> }
  >();
  private readonly refreshTokens = new Map<string, RefreshNode>();
  private readonly bookings = new Map<string, { id: string; tenantId: string; staffId: string; status: string }>([
    ['bkg-m2-1', { id: 'bkg-m2-1', tenantId: 'salon-melati', staffId: 'stf-sari', status: 'CONFIRMED' }],
    ['bkg-m2-2', { id: 'bkg-m2-2', tenantId: 'salon-melati', staffId: 'stf-dani', status: 'CONFIRMED' }],
    ['bkg-m2-3', { id: 'bkg-m2-3', tenantId: 'barber-jaya', staffId: 'stf-andi', status: 'CONFIRMED' }],
  ]);

  constructor(@Inject(M2_CLOCK) private readonly clock: M2ClockFn) {
    this.seed();
  }

  seed(): void {
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync('MelatiM2!', salt, 64).toString('hex');
    this.users.set('rina@salonmelati.test', {
      id: 'usr-rina',
      email: 'rina@salonmelati.test',
      passwordHash: `scrypt$${salt}$${hash}`,
      memberships: [
        { tenantId: 'salon-melati', role: 'OWNER' },
        { tenantId: 'barber-jaya', role: 'STAFF', staffId: 'stf-andi' },
      ],
    });
    const staffSalt = randomBytes(16).toString('hex');
    const staffHash = scryptSync('SariM2!', staffSalt, 64).toString('hex');
    this.users.set('sari@salonmelati.test', {
      id: 'usr-sari',
      email: 'sari@salonmelati.test',
      passwordHash: `scrypt$${staffSalt}$${staffHash}`,
      memberships: [{ tenantId: 'salon-melati', role: 'STAFF', staffId: 'stf-sari' }],
    });
  }

  login(email: string, password: string, tenantId?: string) {
    const user = this.users.get(email.toLowerCase());
    if (!user || !this.verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedException('Kredensial tidak valid.');
    }
    const mem = tenantId ? user.memberships.find((m) => m.tenantId === tenantId) : user.memberships[0];
    if (!mem) {
      throw new ForbiddenException('Bukan anggota tenant.');
    }
    return this.issuePair(user.id, mem.tenantId, mem.role, mem.staffId);
  }

  refresh(refreshToken: string) {
    const node = this.refreshTokens.get(refreshToken);
    if (!node) throw new UnauthorizedException('Refresh token tidak dikenal.');
    if (node.used || node.revoked) {
      for (const item of this.refreshTokens.values()) {
        if (item.familyId === node.familyId) item.revoked = true;
      }
      throw new UnauthorizedException('Reuse refresh token terdeteksi; keluarga token dicabut.');
    }
    if (this.clock().getTime() >= node.expiresAtMs) {
      throw new UnauthorizedException('Refresh token kedaluwarsa.');
    }
    const user = Array.from(this.users.values()).find((u) => u.id === node.userId);
    const mem = user?.memberships.find((m) => m.tenantId === node.tenantId);
    if (!user || !mem) throw new UnauthorizedException('Keanggotaan tidak aktif.');
    node.used = true;
    return this.issuePair(user.id, mem.tenantId, mem.role, mem.staffId, node.familyId);
  }

  verifyBearer(authHeader?: string): M2Claims {
    if (!authHeader?.startsWith('Bearer ')) throw new UnauthorizedException('Bearer token wajib diisi.');
    const token = authHeader.slice('Bearer '.length).trim();
    const [h, p, s] = token.split('.');
    const expected = createHmac('sha256', this.jwtSecret).update(`${h}.${p}`).digest('base64url');
    if (s !== expected) throw new UnauthorizedException('Signature JWT tidak valid.');
    const claims = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')) as M2Claims;
    if (claims.exp <= Math.floor(this.clock().getTime() / 1000)) {
      throw new UnauthorizedException('Access token kedaluwarsa.');
    }
    return claims;
  }

  updateBookingWithPolicy(claims: M2Claims, bookingId: string, status: string) {
    const booking = this.bookings.get(bookingId);
    if (!booking || booking.tenantId !== claims.tenantId) {
      throw new NotFoundException({
        type: 'https://antrerapi.test/errors/not-found',
        title: 'Not Found',
        status: HttpStatus.NOT_FOUND,
        detail: `Booking ${bookingId} tidak ditemukan pada tenant ${claims.tenantId}.`,
      });
    }
    if (claims.role === 'STAFF' && booking.staffId !== claims.staffId) {
      throw new ForbiddenException({
        type: 'https://antrerapi.test/errors/forbidden-ownership',
        title: 'Forbidden',
        status: HttpStatus.FORBIDDEN,
        detail: 'Staff hanya boleh mengubah booking miliknya sendiri.',
      });
    }
    booking.status = status;
    return booking;
  }

  private issuePair(sub: string, tenantId: string, role: M2Role, staffId?: string, existingFamilyId?: string) {
    const nowSec = Math.floor(this.clock().getTime() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const body = Buffer.from(
      JSON.stringify({ sub, tenantId, role, staffId, exp: nowSec + 15 * 60 }),
    ).toString('base64url');
    const sig = createHmac('sha256', this.jwtSecret).update(`${header}.${body}`).digest('base64url');
    const accessToken = `${header}.${body}.${sig}`;

    const refreshToken = `rt_${randomBytes(16).toString('hex')}`;
    const familyId = existingFamilyId ?? `fam_${randomBytes(8).toString('hex')}`;
    this.refreshTokens.set(refreshToken, {
      familyId,
      userId: sub,
      tenantId,
      used: false,
      revoked: false,
      expiresAtMs: this.clock().getTime() + 14 * 24 * 60 * 60 * 1000,
    });
    return { accessToken, refreshToken, tenantId, role };
  }

  private verifyPassword(plain: string, stored: string): boolean {
    const [, salt, hex] = stored.split('$');
    if (!salt || !hex) return false;
    const derived = scryptSync(plain, salt, 64);
    const expected = Buffer.from(hex, 'hex');
    return derived.length === expected.length && timingSafeEqual(derived, expected);
  }
}
