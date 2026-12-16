export type Role = 'OWNER' | 'ADMIN' | 'STAFF';
export type Action = 'manage' | 'read' | 'update' | 'create' | 'billing';

export interface AuthUser {
  userId: string;
  tenantId: string;
  role: Role;
  staffId?: string;
}

export interface BookingRecord {
  id: string;
  tenantId: string;
  staffId: string;
  customerName: string;
  status: 'CONFIRMED' | 'CHECKED_IN';
}
