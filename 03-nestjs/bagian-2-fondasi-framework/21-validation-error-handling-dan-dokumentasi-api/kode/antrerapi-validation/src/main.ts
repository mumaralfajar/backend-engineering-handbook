// File: antrerapi-validation/src/main.ts
import 'reflect-metadata';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ValidationProblemException } from './errors/problem-details.js';
import { setupOpenApi } from './swagger/openapi.setup.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(
    new StandardSchemaValidationPipe({
      transform: true,
      exceptionFactory: (issues) =>
        ValidationProblemException.fromStandardSchemaIssues(issues),
    }),
  );

  setupOpenApi(app);
  app.enableShutdownHooks();

  const port = Number(process.env['PORT'] ?? 3000);
  await app.listen(port, '0.0.0.0');
}

void bootstrap();
