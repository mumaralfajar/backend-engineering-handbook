// File: antrerapi-pipeline/src/tenancy/feature.guard.ts
import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Feature } from './tenant-directory.js';
import type { TenantRequest } from './tenant-resolution.middleware.js';

// Decorator metadata bertipe: @RequiresFeature('deposit').
export const RequiresFeature = Reflector.createDecorator<Feature>();

@Injectable()
export class FeatureGuard implements CanActivate {
  private readonly reflector: Reflector;

  constructor(@Inject(Reflector) reflector: Reflector) {
    this.reflector = reflector;
  }

  canActivate(context: ExecutionContext): boolean {
    const feature = this.reflector.getAllAndOverride(RequiresFeature, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!feature) {
      return true;
    }

    const { tenant } = context.switchToHttp().getRequest<TenantRequest>();
    if (!tenant?.features.includes(feature)) {
      throw new ForbiddenException(`Plan tenant tidak mencakup fitur ${feature}.`);
    }
    return true;
  }
}
