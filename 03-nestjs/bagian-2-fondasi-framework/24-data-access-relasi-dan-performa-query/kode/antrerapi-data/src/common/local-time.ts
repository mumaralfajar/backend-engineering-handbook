// File: antrerapi-data/src/common/local-time.ts
// Temporal tersedia bawaan di Node.js 26.

/** Awal hari lokal (00.00 di zona waktu tenant) sebagai instant UTC. */
export function startOfLocalDay(date: string, timeZone: string, plusDays = 0): Date {
  const day = Temporal.PlainDate.from(date).add({ days: plusDays });
  return new Date(day.toZonedDateTime({ timeZone }).epochMilliseconds);
}
