import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  await app.listen(process.env.PORT ? Number(process.argv[2] ?? 3000) : 3000);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  void bootstrap();
}
