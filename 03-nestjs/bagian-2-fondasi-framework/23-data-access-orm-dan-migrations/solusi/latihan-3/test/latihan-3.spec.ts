// File: solusi/latihan-3/test/latihan-3.spec.ts
import 'reflect-metadata';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Latihan3AppModule } from '../src/app.module.js';

describe('Solusi Latihan 3 · PrismaService DI & Outlet REST API', () => {
  const baseUrl =
    process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/belajar';
  const schema = `m23_nest_l3_${randomUUID().replaceAll('-', '').slice(0, 8)}`;
  const url = new URL(baseUrl);
  url.searchParams.set('schema', schema);
  const schemaUrl = url.toString();

  let adminPool: Pool;
  let app: INestApplication;

  beforeAll(async () => {
    adminPool = new Pool({ connectionString: baseUrl });
    await adminPool.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);

    const solusiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
    const prismaBin = path.join(solusiRoot, 'node_modules', 'prisma', 'build', 'index.js');
    execFileSync(
      process.execPath,
      [prismaBin, 'migrate', 'deploy', '--config', 'latihan-3/prisma.config.ts'],
      { cwd: solusiRoot, env: { ...process.env, DATABASE_URL: schemaUrl }, stdio: 'pipe' },
    );

    const moduleRef = await Test.createTestingModule({
      imports: [Latihan3AppModule.forRoot(schemaUrl)],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      await adminPool?.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await adminPool?.end();
    }
  });

  it('POST outlet baru dan GET mengembalikan 201 lalu daftar 200', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/outlets')
      .send({ code: 'jkt-kemang', name: 'Kemang Studio', capacity: 8 })
      .expect(201);

    const list = await request(app.getHttpServer()).get('/api/v1/outlets').expect(200);
    expect((list.body as Array<{ code: string }>)[0]?.code).toBe('JKT-KEMANG');
  });

  it('POST duplikat kode outlet mengembalikan 409 Conflict', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/outlets')
      .send({ code: 'JKT-KEMANG', name: 'Duplikat', capacity: 4 })
      .expect(409);
  });

  it('PATCH memperbarui kapasitas outlet dan mengembalikan 404 bila kode tidak ada', async () => {
    const patched = await request(app.getHttpServer())
      .patch('/api/v1/outlets/JKT-KEMANG')
      .send({ capacity: 12 })
      .expect(200);
    expect((patched.body as { capacity: number }).capacity).toBe(12);

    await request(app.getHttpServer())
      .patch('/api/v1/outlets/TIDAK-ADA')
      .send({ capacity: 5 })
      .expect(404);
  });

  it('body atau parameter yang tidak sah dijawab 400/404 tanpa mengubah data', async () => {
    const server = app.getHttpServer();
    const before = await request(server).get('/api/v1/outlets').expect(200);

    for (const body of [
      {},
      { code: '   ', name: 'Kosong', capacity: 4 },
      { code: 'A/B', name: 'Garis Miring', capacity: 4 },
      { code: 'JKT-NUL', name: 'a\u0000b', capacity: 4 },
      { code: 'JKT-NEG', name: 'Negatif', capacity: -1 },
      { code: 'JKT-NOL', name: 'Nol', capacity: 0 },
      { code: 'JKT-NULL', name: null, capacity: 4 },
    ]) {
      await request(server).post('/api/v1/outlets').send(body).expect(400);
    }
    for (const body of [{}, { capacity: 'x' }, { capacity: 1.5 }, { capacity: null }]) {
      await request(server).patch('/api/v1/outlets/JKT-KEMANG').send(body).expect(400);
    }
    await request(server).patch('/api/v1/outlets/%00').send({ capacity: 5 }).expect(404);

    const after = await request(server).get('/api/v1/outlets').expect(200);
    expect(after.body).toEqual(before.body);
  });

  it('startup gagal bila password database salah', async () => {
    const wrongPassword = new URL(schemaUrl);
    wrongPassword.password = 'password-sengaja-salah';
    const moduleRef = await Test.createTestingModule({
      imports: [Latihan3AppModule.forRoot(wrongPassword.toString())],
    }).compile();
    try {
      await expect(moduleRef.init()).rejects.toThrow(/password authentication failed/);
    } finally {
      await moduleRef.close();
    }
  });
});
