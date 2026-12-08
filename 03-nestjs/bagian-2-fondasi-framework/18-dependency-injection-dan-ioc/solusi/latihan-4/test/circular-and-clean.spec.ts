import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import {
  CircularBookingService,
  CleanAcyclicModule,
  CleanBookingService,
  LegacyCircularModule,
} from '../src/circular-and-clean.module.js';

describe('Latihan 4 — forwardRef vs Clean Acyclic Refactor', () => {
  it('menyelesaikan siklus dengan forwardRef dan memberi hasil setara sesudah refaktor acyclic', async () => {
    const legacyRef = await Test.createTestingModule({
      imports: [LegacyCircularModule],
    }).compile();

    const cleanRef = await Test.createTestingModule({
      imports: [CleanAcyclicModule],
    }).compile();

    const legacyBooking = legacyRef.get(CircularBookingService);
    const cleanBooking = cleanRef.get(CleanBookingService);

    expect(legacyBooking.createSummary('vip-001')).toBe('vip-001:whatsapp');
    expect(cleanBooking.createSummary('vip-001')).toBe('vip-001:whatsapp');
    expect(legacyBooking.createSummary('reg-009')).toBe('reg-009:sms');
    expect(cleanBooking.createSummary('reg-009')).toBe('reg-009:sms');

    await legacyRef.close();
    await cleanRef.close();
  });
});
