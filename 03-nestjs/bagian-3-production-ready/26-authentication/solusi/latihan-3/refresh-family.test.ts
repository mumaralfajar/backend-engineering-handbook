import assert from 'node:assert/strict';
import test from 'node:test';

interface TokenNode {
  familyId: string;
  used: boolean;
  revoked: boolean;
}

export class RefreshFamilyStore {
  private readonly tokens = new Map<string, TokenNode>();

  issue(token: string, familyId: string): void {
    this.tokens.set(token, { familyId, used: false, revoked: false });
  }

  rotate(oldToken: string, nextToken: string): void {
    const node = this.tokens.get(oldToken);
    if (!node) throw new Error('Token tidak ditemukan');
    if (node.used || node.revoked) {
      for (const item of this.tokens.values()) {
        if (item.familyId === node.familyId) item.revoked = true;
      }
      throw new Error('Reuse terdeteksi: seluruh keluarga dicabut');
    }
    node.used = true;
    this.tokens.set(nextToken, { familyId: node.familyId, used: false, revoked: false });
  }
}

test('reuse refresh token lama mencabut seluruh keluarga token', () => {
  const store = new RefreshFamilyStore();
  store.issue('rt-1', 'fam-a');
  store.rotate('rt-1', 'rt-2');
  assert.throws(() => store.rotate('rt-1', 'rt-3'), /Reuse terdeteksi/);
  assert.throws(() => store.rotate('rt-2', 'rt-4'), /Reuse terdeteksi/);
});
