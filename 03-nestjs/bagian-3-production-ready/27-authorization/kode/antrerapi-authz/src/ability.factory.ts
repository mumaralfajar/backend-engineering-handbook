import { Injectable } from '@nestjs/common';
import type { Action, AuthUser, BookingRecord } from './authz.types.js';

export interface AppAbility {
  canBooking(action: Action, booking: BookingRecord): boolean;
  canBilling(): boolean;
  canManageServices(): boolean;
}

@Injectable()
export class AbilityFactory {
  defineAbilityFor(user: AuthUser): AppAbility {
    return {
      canBooking: (action: Action, booking: BookingRecord): boolean => {
        if (booking.tenantId !== user.tenantId) {
          return false;
        }
        if (user.role === 'OWNER' || user.role === 'ADMIN') {
          return action === 'read' || action === 'update' || action === 'create' || action === 'manage';
        }
        if (user.role === 'STAFF') {
          return Boolean(user.staffId) && booking.staffId === user.staffId && (action === 'read' || action === 'update');
        }
        return false;
      },
      canBilling: (): boolean => user.role === 'OWNER',
      canManageServices: (): boolean => user.role === 'OWNER' || user.role === 'ADMIN',
    };
  }
}
