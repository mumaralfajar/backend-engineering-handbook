import assert from 'node:assert/strict';
import test from 'node:test';

export function isCronMinuteMatchWib(utcIso: string, targetHour: number, targetMinute: number): boolean {
  const utcMs = Date.parse(utcIso);
  const wibDate = new Date(utcMs + 7 * 60 * 60 * 1000);
  return wibDate.getUTCHours() === targetHour && wibDate.getUTCMinutes() === targetMinute;
}

test('isCronMinuteMatchWib mencocokkan jam 09:00 WIB dengan 02:00 UTC', () => {
  assert.equal(isCronMinuteMatchWib('2026-12-10T02:00:00.000Z', 9, 0), true);
  assert.equal(isCronMinuteMatchWib('2026-12-10T03:00:00.000Z', 9, 0), false);
});
