import { CanActivate, ExecutionContext, ForbiddenException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthUser, Role } from './authz.types.js';
import { ROLES_KEY } from './roles.decorator.js';

export interface AuthzRequest {
  headers: Record<string, string | string[] | undefined>;
  user?: AuthUser;
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthzRequest>();
    req.user = this.extractSimulatedUser(req.headers);

    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    if (!requiredRoles.includes(req.user.role)) {
      throw new ForbiddenException({
        type: 'https://antrerapi.test/errors/forbidden-role',
        title: 'Forbidden',
        status: HttpStatus.FORBIDDEN,
        detail: `Role ${req.user.role} tidak memiliki izin untuk mengakses resource ini.`,
      });
    }
    return true;
  }

  private extractSimulatedUser(headers: Record<string, string | string[] | undefined>): AuthUser {
    const role = ((Array.isArray(headers['x-mock-role']) ? headers['x-mock-role'][0] : headers['x-mock-role']) ??
      'STAFF') as Role;
    const tenantId =
      (Array.isArray(headers['x-tenant-slug']) ? headers['x-tenant-slug'][0] : headers['x-tenant-slug']) ??
      'salon-melati';
    const userId =
      (Array.isArray(headers['x-mock-user-id']) ? headers['x-mock-user-id'][0] : headers['x-mock-user-id']) ??
      'usr-demo';
    const staffId = Array.isArray(headers['x-mock-staff-id'])
      ? headers['x-mock-staff-id'][0]
      : headers['x-mock-staff-id'];

    return { userId, tenantId, role, staffId };
  }
}
