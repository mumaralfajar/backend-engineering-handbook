// File: antrerapi-data/src/availability/slots.ts
// Fungsi murni: tidak menyentuh database maupun jam sistem, sehingga mudah diuji.

export const SLOT_STEP_MINUTES = 15;
export const LEAD_TIME_MINUTES = 60;

export interface BusyRange {
  startsAt: Date;
  blockedUntil: Date;
}

export interface SlotInput {
  date: string;
  timeZone: string;
  workStartMinute: number;
  workEndMinute: number;
  durationMinutes: number;
  bufferMinutes: number;
  now: Date;
  busy: BusyRange[];
}

export function computeSlots(input: SlotInput): string[] {
  const midnight = Temporal.PlainDate.from(input.date).toPlainDateTime();
  const earliest = input.now.getTime() + LEAD_TIME_MINUTES * 60_000;
  const slots: string[] = [];

  for (
    let minute = input.workStartMinute;
    // Durasi harus selesai sebelum jam tutup; jeda boleh melewatinya.
    minute + input.durationMinutes <= input.workEndMinute;
    minute += SLOT_STEP_MINUTES
  ) {
    const start = midnight.add({ minutes: minute }).toZonedDateTime(input.timeZone);
    const startMs = start.epochMilliseconds;
    const blockedUntilMs = startMs + (input.durationMinutes + input.bufferMinutes) * 60_000;
    // Rentang setengah terbuka [mulai, selesai): booking yang bersambungan tidak bentrok.
    const overlaps = input.busy.some(
      (range) => startMs < range.blockedUntil.getTime() && blockedUntilMs > range.startsAt.getTime(),
    );
    if (startMs >= earliest && !overlaps) {
      slots.push(start.toString({ timeZoneName: 'never', smallestUnit: 'second' }));
    }
  }
  return slots;
}
