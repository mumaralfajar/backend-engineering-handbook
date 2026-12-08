// File: antrerapi-pipeline/test/pipe-order.e2e.spec.ts
import 'reflect-metadata';
import {
  type ArgumentMetadata,
  Controller,
  Get,
  Param,
  type PipeTransform,
  Query,
  UsePipes,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

const order: string[] = [];

// Pipe global async yang hanya lambat untuk argumen q.
const slowForQuery: PipeTransform = {
  async transform(value: unknown, metadata: ArgumentMetadata) {
    if (metadata.data === 'q') {
      await new Promise((resolve) => setImmediate(resolve));
    }
    order.push(`global:${metadata.data}`);
    return value;
  },
};

const syncRoutePipe: PipeTransform = {
  transform(value: unknown, metadata: ArgumentMetadata) {
    order.push(`route:${metadata.data}`);
    return value;
  },
};

@Controller('items')
class ItemsController {
  @Get(':id')
  @UsePipes(syncRoutePipe)
  read(@Param('id') id: string, @Query('q') q: string) {
    return { id, q };
  }
}

describe('Urutan pipe antar-argumen', () => {
  it('menjaga urutan per argumen, bukan per tingkat', async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [ItemsController] }).compile();
    const app = moduleRef.createNestApplication({ logger: false });
    app.useGlobalPipes(slowForQuery);
    await app.init();

    try {
      await request(app.getHttpServer()).get('/items/a?q=b').expect(200);

      expect(order).toEqual(['global:id', 'route:id', 'global:q', 'route:q']);
    } finally {
      await app.close();
    }
  });
});
