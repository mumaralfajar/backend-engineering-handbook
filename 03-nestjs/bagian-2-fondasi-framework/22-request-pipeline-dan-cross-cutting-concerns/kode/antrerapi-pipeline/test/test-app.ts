// File: antrerapi-pipeline/test/test-app.ts
import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/http/configure-app.js';
import { LOG_DESTINATION } from '../src/logging/logging.module.js';

export type LogLine = Record<string, unknown> & { msg?: string };

export interface TestApp {
  app: INestApplication;
  rawLines: string[];
  logs(): LogLine[];
  clear(): void;
}

export async function createTestApp(
  customize: (builder: TestingModuleBuilder) => TestingModuleBuilder = (b) => b,
): Promise<TestApp> {
  const rawLines: string[] = [];
  const builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(LOG_DESTINATION)
    .useValue({ write: (line: string) => rawLines.push(line) });
  const moduleRef = await customize(builder).compile();

  const app = moduleRef.createNestApplication({ bufferLogs: true });
  configureApp(app);
  await app.init();

  return {
    app,
    rawLines,
    logs: () => rawLines.map((line) => JSON.parse(line) as LogLine),
    clear: () => {
      rawLines.length = 0;
    },
  };
}
