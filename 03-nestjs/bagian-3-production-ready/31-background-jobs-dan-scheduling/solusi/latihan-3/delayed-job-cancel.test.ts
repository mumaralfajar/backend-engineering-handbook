import assert from 'node:assert/strict';
import test from 'node:test';

export class DelayedReminderQueue {
  private readonly jobs = new Map<string, number>();

  schedule(bookingId: string, runAtMs: number): string {
    const jobId = `reminder:${bookingId}`;
    this.jobs.set(jobId, runAtMs);
    return jobId;
  }

  cancel(bookingId: string): boolean {
    return this.jobs.delete(`reminder:${bookingId}`);
  }

  has(bookingId: string): boolean {
    return this.jobs.has(`reminder:${bookingId}`);
  }
}

test('DelayedReminderQueue menghapus job lama menggunakan jobId deterministik', () => {
  const q = new DelayedReminderQueue();
  q.schedule('bkg-1', 10_000);
  assert.equal(q.has('bkg-1'), true);
  assert.equal(q.cancel('bkg-1'), true);
  assert.equal(q.has('bkg-1'), false);
});
