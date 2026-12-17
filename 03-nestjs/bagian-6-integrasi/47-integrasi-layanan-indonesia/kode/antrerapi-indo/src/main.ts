import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  await app.listen(process.env.PORT ? Number(process.env.PORT) : 3000);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  void bootstrap();
}
