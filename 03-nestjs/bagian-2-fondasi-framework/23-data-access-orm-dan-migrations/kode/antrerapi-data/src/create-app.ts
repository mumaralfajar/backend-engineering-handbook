// File: antrerapi-data/src/create-app.ts
import 'reflect-metadata';
import type { INestApplication, NestApplicationOptions } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

export async function createApp(
  databaseUrl?: string,
  options: NestApplicationOptions = {},
): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule.forRoot(databaseUrl), options);
  // Tanpa baris ini SIGTERM mematikan proses tanpa memanggil onApplicationShutdown().
  app.enableShutdownHooks();
  return app;
}
