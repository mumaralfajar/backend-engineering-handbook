import { HttpStatus, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const CLOCK = Symbol('CLOCK');
export const JWT_SECRET = Symbol('JWT_SECRET');

export interface AccessTokenPayload {
  sub: string;
  email: string;
  tenantId: string;
  role: string;
  iat: number;
  exp: number;
}

interface RefreshRecord {
  familyId: string;
  userId: string;
  tenantId: string;
  used: boolean;
  revoked: boolean;
  expiresAtMs: number;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
}

const ACCESS_TTL_SECONDS = 15 * 60; // 15 menit
const REFRESH_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 hari

@Injectable()
export class TokenService {
  private readonly refreshStore = new Map<string, RefreshRecord>();

  constructor(
    @Inject(CLOCK) private readonly clock: () => Date,
    @Inject(JWT_SECRET) private readonly secret: string,
  ) {}

  issuePair(input: { sub: string; email: string; tenantId: string; role: string }, existingFamilyId?: string): TokenPair {
    const nowSec = Math.floor(this.clock().getTime() / 1000);
    const payload: AccessTokenPayload = {
      sub: input.sub,
      email: input.email,
      tenantId: input.tenantId,
      role: input.role,
      iat: nowSec,
      exp: nowSec + ACCESS_TTL_SECONDS,
    };

    const accessToken = this.signJwt(payload);
    const refreshToken = `rt_${randomBytes(24).toString('hex')}`;
    const familyId = existingFamilyId ?? `fam_${randomBytes(12).toString('hex')}`;

    this.refreshStore.set(refreshToken, {
      familyId,
      userId: input.sub,
      tenantId: input.tenantId,
      used: false,
      revoked: false,
      expiresAtMs: this.clock().getTime() + REFRESH_TTL_MS,
    });

    return {
      accessToken,
      refreshToken,
      expiresInSeconds: ACCESS_TTL_SECONDS,
    };
  }

  verifyAccessToken(token: string): AccessTokenPayload {
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw this.unauthorized('Format token JWT tidak valid.');
    }
    const [headerB64, payloadB64, sigB64] = parts;
    const expectedSig = this.hmacSha256(`${headerB64}.${payloadB64}`);
    const actualBuf = Buffer.from(sigB64, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) {
      throw this.unauthorized('Signature token tidak valid.');
    }

    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as AccessTokenPayload;
    const nowSec = Math.floor(this.clock().getTime() / 1000);
    if (decoded.exp <= nowSec) {
      throw this.unauthorized('Access token sudah kedaluwarsa.');
    }
    return decoded;
  }

  rotateRefreshToken(
    refreshToken: string,
    lookupUser: (userId: string, tenantId: string) => { email: string; role: string } | undefined,
  ): TokenPair {
    const record = this.refreshStore.get(refreshToken);
    if (!record) {
      throw this.unauthorized('Refresh token tidak dikenali.');
    }

    if (record.used || record.revoked) {
      this.revokeFamily(record.familyId);
      throw this.unauthorized('Pemakaian ulang refresh token terdeteksi; seluruh sesi keluarga token dicabut.');
    }

    if (this.clock().getTime() >= record.expiresAtMs) {
      record.revoked = true;
      throw this.unauthorized('Refresh token sudah kedaluwarsa.');
    }

    const member = lookupUser(record.userId, record.tenantId);
    if (!member) {
      this.revokeFamily(record.familyId);
      throw this.unauthorized('Keanggotaan tenant tidak lagi aktif.');
    }

    record.used = true;
    return this.issuePair(
      {
        sub: record.userId,
        email: member.email,
        tenantId: record.tenantId,
        role: member.role,
      },
      record.familyId,
    );
  }

  isFamilyRevoked(refreshToken: string): boolean {
    return this.refreshStore.get(refreshToken)?.revoked ?? false;
  }

  private revokeFamily(familyId: string): void {
    for (const rec of this.refreshStore.values()) {
      if (rec.familyId === familyId) {
        rec.revoked = true;
      }
    }
  }

  private signJwt(payload: AccessTokenPayload): string {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = this.hmacSha256(`${header}.${body}`);
    return `${header}.${body}.${sig}`;
  }

  private hmacSha256(data: string): string {
    return createHmac('sha256', this.secret).update(data).digest('base64url');
  }

  private unauthorized(detail: string): UnauthorizedException {
    return new UnauthorizedException({
      type: 'https://antrerapi.test/errors/unauthorized',
      title: 'Unauthorized',
      status: HttpStatus.UNAUTHORIZED,
      detail,
    });
  }
}
