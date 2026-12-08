// File: antrerapi-pipeline/test/nestjs-pino-behavior.e2e.spec.ts
import { Logger } from '@nestjs/common';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestApp } from './test-app.js';

// Mengunci perilaku nestjs-pino 5.3.2 yang dibahas di materi.
describe('Perilaku nestjs-pino', () => {
  it('membuang object yang ditaruh setelah pesan, dan menyimpan object yang ditaruh sebelumnya', async () => {
    const ctx = await createTestApp();
    ctx.clear();
    const logger = new Logger('Demo');

    try {
      logger.log('pesan di depan', { bookingId: 'BKG-1' });
      logger.log({ bookingId: 'BKG-2' }, 'object di depan');

      const [lost, kept] = ctx.logs();
      expect(lost).toMatchObject({ msg: 'pesan di depan', context: 'Demo' });
      expect(lost).not.toHaveProperty('bookingId');
      expect(kept).toMatchObject({ msg: 'object di depan', bookingId: 'BKG-2' });
    } finally {
      await ctx.app.close();
    }
  });

  it('aplikasi kedua dalam satu proses tetap menulis ke destination aplikasi pertama', async () => {
    // Logger pertama di file ini sudah dibuat oleh test di atas.
    const second = await createTestApp();
    second.clear();

    try {
      await request(second.app.getHttpServer()).get('/health').expect(200);

      expect(second.rawLines).toHaveLength(0);
    } finally {
      await second.app.close();
    }
  });
});
