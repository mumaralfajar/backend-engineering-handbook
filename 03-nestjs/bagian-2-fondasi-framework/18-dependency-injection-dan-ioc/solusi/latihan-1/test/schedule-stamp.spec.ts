import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import {
  CLOCK_TOKEN,
  ScheduleStampModule,
  ScheduleStampService,
} from '../src/schedule-stamp.module.js';

describe('Latihan 1 — Injection Token & useValue Clock', () => {
  it('menyuntikkan clock palsu deterministik saat unit/module test', async () => {
    const fixedClock = { now: () => new Date('2026-12-08T10:15:00.000Z') };

    const moduleRef = await Test.createTestingModule({
      imports: [ScheduleStampModule],
    })
      .overrideProvider(CLOCK_TOKEN)
      .useValue(fixedClock)
      .compile();

    const service = moduleRef.get(ScheduleStampService);
    expect(service.stampBooking('salon-melati')).toBe(
      'salon-melati|2026-12-08T10:15:00.000Z',
    );

    await moduleRef.close();
  });
});
