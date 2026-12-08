import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { panggilDenganPenyebab, StudioGatewayError } from './custom-error-cause.ts';

describe('latihan-1 custom-error-cause', () => {
  it('menyimpan custom kode error dan cause asli', () => {
    assert.throws(
      () => panggilDenganPenyebab(),
      (err: unknown) =>
        err instanceof StudioGatewayError &&
        err.kode === 'GATEWAY_GAGAL' &&
        err.cause instanceof RangeError,
    );
  });
});
