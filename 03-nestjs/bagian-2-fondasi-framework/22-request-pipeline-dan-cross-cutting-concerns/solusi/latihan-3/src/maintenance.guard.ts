// File: latihan-3/src/maintenance.guard.ts
import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

export const AllowDuringMaintenance = Reflector.createDecorator<boolean, boolean>({
  transform: (value = true) => value,
});

export const MAINTENANCE_STATE = Symbol('MAINTENANCE_STATE');

export interface MaintenanceState {
  active: boolean;
  retryAfterSeconds: number;
}

@Injectable()
export class MaintenanceGuard implements CanActivate {
  private readonly reflector: Reflector;
  private readonly state: MaintenanceState;

  constructor(
    @Inject(Reflector) reflector: Reflector,
    @Inject(MAINTENANCE_STATE) state: MaintenanceState,
  ) {
    this.reflector = reflector;
    this.state = state;
  }

  canActivate(context: ExecutionContext): boolean {
    // Metadata di route mengalahkan metadata di controller.
    const allowed = this.reflector.getAllAndOverride(AllowDuringMaintenance, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!this.state.active || allowed) {
      return true;
    }

    context
      .switchToHttp()
      .getResponse<{ setHeader(name: string, value: string): unknown }>()
      .setHeader('Retry-After', String(this.state.retryAfterSeconds));
    throw new ServiceUnavailableException('AntreRapi sedang dalam pemeliharaan.');
  }
}
