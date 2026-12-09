// File: antrerapi-data/src/prisma/prisma.service.ts
import {
  Inject,
  Injectable,
  type OnApplicationShutdown,
  type OnModuleInit,
  Optional,
} from '@nestjs/common';
import type { Pool } from 'pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { createPrismaPgConnection } from './prisma-pg-factory.js';
import { DATABASE_URL_TOKEN } from './prisma.constants.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnApplicationShutdown {
  private readonly pool: Pool;

  public constructor(@Optional() @Inject(DATABASE_URL_TOKEN) configuredUrl?: string) {
    const connectionString = configuredUrl ?? process.env.DATABASE_URL;
    if (!connectionString || connectionString.trim().length === 0) {
      throw new Error('DATABASE_URL wajib diisi lewat .env atau environment variable.');
    }
    const connection = createPrismaPgConnection(connectionString);
    super({ adapter: connection.adapter });
    this.pool = connection.pool;
  }

  public async onModuleInit(): Promise<void> {
    // Dengan driver adapter pg, $connect() tidak membuka koneksi. Query nyata membuat
    // password salah atau database mati ketahuan saat startup, bukan saat request pertama.
    await this.$queryRaw`SELECT 1`;
  }

  // Dipanggil setelah server HTTP ditutup. Di onModuleDestroy() server masih melayani
  // request, sehingga menutup pool di sana membuat request yang sedang berjalan gagal.
  public async onApplicationShutdown(): Promise<void> {
    await this.$disconnect();
    await this.pool.end();
  }
}
