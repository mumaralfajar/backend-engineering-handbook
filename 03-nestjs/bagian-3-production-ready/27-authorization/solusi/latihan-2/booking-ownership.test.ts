import assert from 'node:assert/strict';
import test from 'node:test';

interface UserContext {
  tenantId: string;
  role: 'OWNER' | 'ADMIN' | 'STAFF';
  staffId?: string;
}

interface BookingItem {
  tenantId: string;
  staffId: string;
}

export function canModifyBooking(user: UserContext, booking: BookingItem): boolean {
  if (user.tenantId !== booking.tenantId) return false;
  if (user.role === 'OWNER' || user.role === 'ADMIN') return true;
  return user.role === 'STAFF' && Boolean(user.staffId) && user.staffId === booking.staffId;
}

test('STAFF hanya boleh mengubah booking miliknya pada tenant yang sama', () => {
  const bkg = { tenantId: 'salon-melati', staffId: 'stf-sari' };
  assert.equal(canModifyBooking({ tenantId: 'salon-melati', role: 'STAFF', staffId: 'stf-sari' }, bkg), true);
  assert.equal(canModifyBooking({ tenantId: 'salon-melati', role: 'STAFF', staffId: 'stf-dani' }, bkg), false);
  assert.equal(canModifyBooking({ tenantId: 'barber-jaya', role: 'OWNER' }, bkg), false);
});
