import assert from 'node:assert/strict';
import test from 'node:test';

export class GracefulWorkerDrainer {
  private closing = false;
  private active = 0;

  tryStartJob(): boolean {
    if (this.closing) return false;
    this.active += 1;
    return true;
  }

  finishJob(): void {
    this.active = Math.max(0, this.active - 1);
  }

  beginShutdown(): { activeRemaining: number } {
    this.closing = true;
    return { activeRemaining: this.active };
  }
}

test('GracefulWorkerDrainer menolak job baru setelah shutdown dimulai', () => {
  const drainer = new GracefulWorkerDrainer();
  assert.equal(drainer.tryStartJob(), true);
  assert.equal(drainer.beginShutdown().activeRemaining, 1);
  assert.equal(drainer.tryStartJob(), false);
  drainer.finishJob();
  assert.equal(drainer.beginShutdown().activeRemaining, 0);
});
