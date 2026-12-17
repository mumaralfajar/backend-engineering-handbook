import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpStatus,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { AuthUser, Role } from './authz.types.js';
import { ROLES_KEY } from './roles.decorator.js';

export interface AuthzRequest {
  headers: Record<string, string | string[] | undefined>;
  user?: AuthUser;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(@Inject(JwtService) private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthzRequest>();
    const rawAuth = req.headers.authorization;
    const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        type: 'https://antrerapi.test/errors/unauthorized',
        title: 'Unauthorized',
        status: HttpStatus.UNAUTHORIZED,
        detail: 'Bearer JWT wajib disertakan.',
      });
    }

    const token = authHeader.slice('Bearer '.length).trim();
    try {
      const payload = await this.jwtService.verifyAsync<{
        sub: string;
        tenantId: string;
        role: Role;
        staffId?: string;
      }>(token);
      req.user = {
        userId: payload.sub,
        tenantId: payload.tenantId,
        role: payload.role,
        staffId: payload.staffId,
      };
      return true;
    } catch {
      throw new UnauthorizedException({
        type: 'https://antrerapi.test/errors/invalid-token',
        title: 'Unauthorized',
        status: HttpStatus.UNAUTHORIZED,
        detail: 'JWT tidak valid atau kedaluwarsa.',
      });
    }
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthzRequest>();
    const user = req.user;
    if (!user) {
      throw new UnauthorizedException('User belum terautentikasi.');
    }

    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    if (!requiredRoles.includes(user.role)) {
      throw new ForbiddenException({
        type: 'https://antrerapi.test/errors/forbidden-role',
        title: 'Forbidden',
        status: HttpStatus.FORBIDDEN,
        detail: `Role ${user.role} tidak memiliki izin untuk mengakses resource ini.`,
      });
    }
    return true;
  }
}
