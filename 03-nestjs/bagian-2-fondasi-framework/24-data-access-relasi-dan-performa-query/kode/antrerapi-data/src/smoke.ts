// File: antrerapi-data/src/smoke.ts
import 'dotenv/config';
import 'reflect-metadata';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import { createApp } from './create-app.js';

function withSchema(baseUrl: string, schema: string): string {
  const url = new URL(baseUrl);
  url.searchParams.set('schema', schema);
  return url.toString();
}

async function runSmoke(): Promise<void> {
  const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const baseUrl =
    process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/belajar';
  const schema = `m24_nest_smoke_${randomUUID().replaceAll('-', '').slice(0, 8)}`;
  const schemaUrl = withSchema(baseUrl, schema);
  const adminPool = new Pool({ connectionString: baseUrl });

  let app: INestApplication | undefined;
  try {
    await adminPool.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
    const prismaBin = path.join(appRoot, 'node_modules', 'prisma', 'build', 'index.js');
    execFileSync(process.execPath, [prismaBin, 'migrate', 'deploy'], {
      cwd: appRoot,
      env: { ...process.env, DATABASE_URL: schemaUrl },
      stdio: 'pipe',
    });

    // Jalur seed yang sama dengan pembaca: `prisma db seed` menjalankan dist/prisma/seed.js.
    execFileSync(process.execPath, [prismaBin, 'db', 'seed'], {
      cwd: appRoot,
      env: { ...process.env, DATABASE_URL: schemaUrl },
      stdio: 'pipe',
    });

    app = await createApp(schemaUrl, { logger: false });
    await app.listen(0);
    const server = app.getHttpServer() as { address(): AddressInfo | string | null };
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Gagal mendapatkan port smoke test.');
    }

    const base = `http://127.0.0.1:${addr.port}/api/v1/tenants/salon-melati`;
    const get = async <T>(route: string): Promise<T> => {
      const res = await fetch(`${base}${route}`);
      if (res.status !== 200) {
        throw new Error(`Status HTTP smoke tidak terduga untuk ${route}: ${res.status}`);
      }
      return (await res.json()) as T;
    };
    const bookings = await get<{ data: Array<{ code: string }>; nextCursor: string | null }>(
      '/bookings?limit=2',
    );
    // Jalur TypedSQL hasil build ikut diperiksa, bukan hanya query Prisma biasa.
    const report = await get<Array<{ revenueIdr: string }>>(
      '/reports/daily?from=2026-12-10&to=2026-12-10',
    );
    if (bookings.data.length !== 2 || !bookings.nextCursor || report.length === 0) {
      throw new Error(`Data smoke tidak sesuai: ${JSON.stringify({ bookings, report })}`);
    }
    console.log('ESM_DATA_SMOKE_OK');
  } finally {
    try {
      await app?.close();
    } finally {
      try {
        await adminPool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      } finally {
        await adminPool.end();
      }
    }
  }
}

runSmoke().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
