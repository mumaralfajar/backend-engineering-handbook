// File: antrerapi-validation/src/swagger/openapi.setup.ts
import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function setupOpenApi(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('PT AntreRapi Nusantara — Validation & Booking API')
    .setVersion('1.0')
    .setDescription(
      'Kontrak API multi-tenant AntreRapi dengan Zod Standard Schema, legacy ValidationPipe, dan RFC 9457 ProblemDetails.',
    )
    .build();

  const documentFactory = () => SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, documentFactory);
}
