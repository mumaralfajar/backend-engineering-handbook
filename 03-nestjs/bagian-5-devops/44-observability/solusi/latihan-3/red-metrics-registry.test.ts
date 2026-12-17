import assert from 'node:assert/strict';
import { test } from 'node:test';

class RedRegistry {
  private count = 0;
  private errors = 0;

  observe(statusCode: number) {
    this.count += 1;
    if (statusCode >= 500) this.errors += 1;
  }

  exportText(): string {
    return `http_requests_total ${this.count}\nhttp_errors_total ${this.errors}`;
  }
}

test('RED metrics mencatat jumlah request dan error dalam format Prometheus', () => {
  const reg = new RedRegistry();
  reg.observe(200);
  reg.observe(503);
  assert.equal(reg.exportText(), 'http_requests_total 2\nhttp_errors_total 1');
});
