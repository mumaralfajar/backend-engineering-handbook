import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';

interface JwtClaims {
  sub: string;
  tenantId: string;
  exp: number;
}

export function signJwt(claims: Omit<JwtClaims, 'exp'>, secret: string, nowSec: number, ttlSec = 900): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ ...claims, exp: nowSec + ttlSec })).toString('base64url');
  const sig = createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${sig}`;
}

export function verifyJwt(token: string, secret: string, nowSec: number): JwtClaims {
  const [h, p, s] = token.split('.');
  const expected = createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url');
  if (s !== expected) throw new Error('Signature tidak valid');
  const decoded = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')) as JwtClaims;
  if (decoded.exp <= nowSec) throw new Error('Token kedaluwarsa');
  return decoded;
}

test('access token valid sebelum 15 menit dan kedaluwarsa setelah 15 menit', () => {
  const now = 1_796_000_000;
  const token = signJwt({ sub: 'usr-1', tenantId: 'salon-melati' }, 'secret-key', now, 900);
  const claims = verifyJwt(token, 'secret-key', now + 600);
  assert.equal(claims.tenantId, 'salon-melati');
  assert.throws(() => verifyJwt(token, 'secret-key', now + 901), /kedaluwarsa/);
});
