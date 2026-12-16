import assert from 'node:assert/strict';
import test from 'node:test';

export class WhatsAppTemplateDispatcher {
  private readonly usage = new Map<string, number>();
  private readonly allowed = new Set(['booking_confirmed', 'booking_reminder_h1', 'booking_reminder_2h']);

  send(tenantId: string, template: string, limit = 2): boolean {
    if (!this.allowed.has(template)) return false;
    const count = this.usage.get(tenantId) ?? 0;
    if (count >= limit) return false;
    this.usage.set(tenantId, count + 1);
    return true;
  }
}

test('WhatsAppTemplateDispatcher memvalidasi template resmi dan batas kuota tenant', () => {
  const wa = new WhatsAppTemplateDispatcher();
  assert.equal(wa.send('salon-melati', 'promo_bebas', 2), false);
  assert.equal(wa.send('salon-melati', 'booking_confirmed', 2), true);
  assert.equal(wa.send('salon-melati', 'booking_reminder_h1', 2), true);
  assert.equal(wa.send('salon-melati', 'booking_reminder_2h', 2), false);
});
