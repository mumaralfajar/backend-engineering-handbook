// File: antrerapi-config/src/main.ts
import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import type { ValidatedEnv } from './config/env.schema.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  const configService = app.get(ConfigService<ValidatedEnv, true>);
  const port = configService.get('PORT', { infer: true });

  await app.listen(port, '0.0.0.0');
  console.log(`AntreRapi Config module listening on http://127.0.0.1:${port}`);
}

await bootstrap();
