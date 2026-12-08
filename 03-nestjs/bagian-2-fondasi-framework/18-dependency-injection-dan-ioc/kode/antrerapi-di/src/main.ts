// File: antrerapi-di/src/main.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  const port = Number(process.env['PORT'] ?? 3018);
  await app.listen(port, '0.0.0.0');
  console.log(`AntreRapi DI module listening on http://127.0.0.1:${port}`);
}

await bootstrap();
