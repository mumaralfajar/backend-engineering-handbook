import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import {
  LifecycleModule,
  LifecycleTrackerService,
} from '../src/lifecycle.module.js';

describe('Latihan 4 · Lifecycle Hooks & Graceful Shutdown', () => {
  it('menjalankan onModuleInit saat init lalu beforeApplicationShutdown dan onApplicationShutdown saat close', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [LifecycleModule],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.enableShutdownHooks();

    const tracker = app.get(LifecycleTrackerService);
    expect(tracker.events).toEqual([]);

    await app.init();
    expect(tracker.events).toEqual(['onModuleInit']);

    await app.close();
    expect(tracker.events).toEqual([
      'onModuleInit',
      'beforeApplicationShutdown:none',
      'onApplicationShutdown:none',
    ]);
  });
});
