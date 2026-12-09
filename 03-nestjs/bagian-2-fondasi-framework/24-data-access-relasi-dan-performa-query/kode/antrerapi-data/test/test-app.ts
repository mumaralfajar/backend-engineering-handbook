// File: antrerapi-data/test/test-app.ts
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { Clock } from '../src/common/clock.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { seedAntreRapi } from '../src/prisma/seed.js';
import {
  createEphemeralSchema,
  type EphemeralSchemaContext,
  resolveAppRoot,
  runPrismaMigrateDeploy,
} from './pg-schema-helper.js';

/** Selasa, 8 Desember 2026 pukul 09.00 WIB. */
export const FIXED_NOW = new Date('2026-12-08T02:00:00.000Z');

export interface TestApp {
  ctx: EphemeralSchemaContext;
  app: INestApplication;
  prisma: PrismaService;
  close: () => Promise<void>;
}

/** Aplikasi lengkap di atas schema sementara yang sudah di-migrate dan di-seed. */
export async function startTestApp(prefix: string): Promise<TestApp> {
  const ctx = await createEphemeralSchema(prefix);
  let app: INestApplication | undefined;
  const close = async (): Promise<void> => {
    try {
      await app?.close();
    } finally {
      await ctx.cleanup();
    }
  };
  try {
    runPrismaMigrateDeploy(resolveAppRoot(), ctx.schemaUrl);
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.forRoot(ctx.schemaUrl)],
    })
      .overrideProvider(Clock)
      .useValue({ now: () => FIXED_NOW })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    const prisma = app.get(PrismaService);
    await seedAntreRapi(prisma);
    return { ctx, app, prisma, close };
  } catch (error: unknown) {
    await close();
    throw error;
  }
}
