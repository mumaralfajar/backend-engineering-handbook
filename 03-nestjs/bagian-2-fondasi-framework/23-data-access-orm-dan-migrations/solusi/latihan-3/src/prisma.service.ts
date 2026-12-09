// File: solusi/latihan-3/src/prisma.service.ts
import { Inject, Injectable, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaClient } from './generated/prisma/client.js';

export const LATIHAN3_DB_URL = Symbol('LATIHAN3_DB_URL');

@Injectable()
export class Latihan3PrismaService extends PrismaClient implements OnModuleInit, OnApplicationShutdown {
  private readonly pool: Pool;

  public constructor(@Inject(LATIHAN3_DB_URL) databaseUrl: string) {
    const schema = new URL(databaseUrl).searchParams.get('schema') ?? undefined;
    const pool = new Pool({ connectionString: databaseUrl, max: 5, connectionTimeoutMillis: 5000 });
    super({ adapter: new PrismaPg(pool, schema ? { schema } : undefined) });
    this.pool = pool;
  }

  public async onModuleInit(): Promise<void> {
    // $connect() pada driver adapter pg tidak membuka koneksi; query nyata baru fail-fast.
    await this.$queryRaw`SELECT 1`;
  }

  // Berjalan setelah server HTTP ditutup, sehingga request yang sedang diproses tidak terputus.
  public async onApplicationShutdown(): Promise<void> {
    await this.$disconnect();
    await this.pool.end();
  }
}
