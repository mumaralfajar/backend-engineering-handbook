import 'reflect-metadata';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { EnvLookupService, PrecedenceModule } from '../src/precedence.module.js';

describe('Latihan 3 — Precedence process.env > .env.development > .env', () => {
  it('memilih file env spesifik lebih dulu dan tetap dikalahkan oleh process.env', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'antrerapi-lat3-'));
    const envBase = join(dir, '.env');
    const envDev = join(dir, '.env.development');

    await writeFile(
      envBase,
      'LAT3_APP_TITLE=AntreRapi-Base\nLAT3_QUEUE_NAME=base-queue\nLAT3_OS_WINNER=from-base\n',
    );
    await writeFile(
      envDev,
      'LAT3_QUEUE_NAME=dev-queue\nLAT3_OS_WINNER=from-dev-file\n',
    );

    const prevKeys = {
      LAT3_APP_TITLE: process.env['LAT3_APP_TITLE'],
      LAT3_QUEUE_NAME: process.env['LAT3_QUEUE_NAME'],
      LAT3_OS_WINNER: process.env['LAT3_OS_WINNER'],
    };

    process.env['LAT3_OS_WINNER'] = 'from-os-env';

    try {
      const moduleRef = await Test.createTestingModule({
        imports: [PrecedenceModule.forFiles([envDev, envBase])],
      }).compile();

      const lookup = moduleRef.get(EnvLookupService);
      expect(lookup.snapshot()).toEqual({
        appTitle: 'AntreRapi-Base',
        queueName: 'dev-queue',
        osOverrideKey: 'from-os-env',
      });

      await moduleRef.close();
    } finally {
      for (const [k, v] of Object.entries(prevKeys)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      await rm(dir, { recursive: true, force: true });
    }
  });
});
