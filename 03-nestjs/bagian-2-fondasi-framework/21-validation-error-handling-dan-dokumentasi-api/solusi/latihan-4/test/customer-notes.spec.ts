import 'reflect-metadata';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { CustomerNotesController } from '../src/customer-notes.controller.js';

describe('Latihan 4 · @nestjs/swagger + Zod toJSONSchema', () => {
  it('membangkitkan spesifikasi OpenAPI /docs-json untuk controller beranotasi', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [CustomerNotesController],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.useGlobalPipes(new StandardSchemaValidationPipe({ transform: true }));

    const config = new DocumentBuilder()
      .setTitle('AntreRapi Notes API')
      .setVersion('1.0')
      .build();
    SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, config));

    await app.init();

    try {
      const spec = await request(app.getHttpServer()).get('/docs-json');
      expect(spec.status).toBe(200);
      expect(spec.body.paths['/customer-notes']).toBeDefined();
    } finally {
      await app.close();
    }
  });
});
