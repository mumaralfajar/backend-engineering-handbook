import { ForbiddenException, HttpStatus, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { PasswordHasher } from './password.hasher.js';
import { type TokenPair, TokenService } from './token.service.js';

export interface TenantMembership {
  tenantId: string;
  role: 'OWNER' | 'ADMIN' | 'STAFF';
}

interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
  memberships: TenantMembership[];
}

@Injectable()
export class AuthService {
  private readonly users: StoredUser[];

  constructor(
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(TokenService) private readonly tokenService: TokenService,
  ) {
    this.users = [
      {
        id: 'usr-rina',
        email: 'rina@salonmelati.test',
        passwordHash: this.hasher.hash('RahasiaMelati2026!'),
        memberships: [
          { tenantId: 'salon-melati', role: 'OWNER' },
          { tenantId: 'barber-jaya', role: 'STAFF' },
        ],
      },
    ];
  }

  login(email: string, password: string, preferredTenantId?: string): TokenPair & { tenantId: string; role: string } {
    const user = this.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user || !this.hasher.verify(password, user.passwordHash)) {
      throw new UnauthorizedException({
        type: 'https://antrerapi.test/errors/invalid-credentials',
        title: 'Invalid Credentials',
        status: HttpStatus.UNAUTHORIZED,
        detail: 'Email atau password tidak sesuai.',
      });
    }

    const membership = preferredTenantId
      ? user.memberships.find((m) => m.tenantId === preferredTenantId)
      : user.memberships[0];

    if (!membership) {
      throw new ForbiddenException({
        type: 'https://antrerapi.test/errors/tenant-membership-required',
        title: 'Forbidden',
        status: HttpStatus.FORBIDDEN,
        detail: 'Pengguna tidak terdaftar pada tenant yang dipilih.',
      });
    }

    const pair = this.tokenService.issuePair({
      sub: user.id,
      email: user.email,
      tenantId: membership.tenantId,
      role: membership.role,
    });

    return { ...pair, tenantId: membership.tenantId, role: membership.role };
  }

  refresh(refreshToken: string): TokenPair {
    return this.tokenService.rotateRefreshToken(refreshToken, (userId, tenantId) => {
      const user = this.users.find((u) => u.id === userId);
      const membership = user?.memberships.find((m) => m.tenantId === tenantId);
      if (!user || !membership) {
        return undefined;
      }
      return { email: user.email, role: membership.role };
    });
  }

  switchTenant(userId: string, targetTenantId: string): TokenPair & { tenantId: string; role: string } {
    const user = this.users.find((u) => u.id === userId);
    const membership = user?.memberships.find((m) => m.tenantId === targetTenantId);
    if (!user || !membership) {
      throw new ForbiddenException({
        type: 'https://antrerapi.test/errors/forbidden-tenant',
        title: 'Forbidden',
        status: HttpStatus.FORBIDDEN,
        detail: `Anda bukan anggota tenant ${targetTenantId}.`,
      });
    }

    const pair = this.tokenService.issuePair({
      sub: user.id,
      email: user.email,
      tenantId: membership.tenantId,
      role: membership.role,
    });

    return { ...pair, tenantId: membership.tenantId, role: membership.role };
  }
}
