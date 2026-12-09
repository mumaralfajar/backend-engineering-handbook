// File: antrerapi-data/src/prisma/prisma.service.ts
import {
  Inject,
  Injectable,
  type OnApplicationShutdown,
  type OnModuleInit,
  Optional,
} from '@nestjs/common';
import type { Pool } from 'pg';
import { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { createPrismaPgConnection } from './prisma-pg-factory.js';
import { DATABASE_URL_TOKEN } from './prisma.constants.js';

export type QueryListener = (event: Prisma.QueryEvent) => void;

type ClientOptions = Prisma.PrismaClientOptions & { log: [{ emit: 'event'; level: 'query' }] };

@Injectable()
export class PrismaService
  extends PrismaClient<ClientOptions>
  implements OnModuleInit, OnApplicationShutdown
{
  private readonly pool: Pool;
  private readonly queryListeners = new Set<QueryListener>();

  public constructor(@Optional() @Inject(DATABASE_URL_TOKEN) configuredUrl?: string) {
    const connectionString = configuredUrl ?? process.env.DATABASE_URL;
    if (!connectionString || connectionString.trim().length === 0) {
      throw new Error('DATABASE_URL wajib diisi lewat .env atau environment variable.');
    }
    const connection = createPrismaPgConnection(connectionString);
    super({ adapter: connection.adapter, log: [{ emit: 'event', level: 'query' }] });
    this.pool = connection.pool;
    // $on tidak bisa dibatalkan, jadi cukup satu langganan yang meneruskan ke pendengar.
    this.$on('query', (event) => {
      for (const listener of this.queryListeners) {
        listener(event);
      }
    });
  }

  /** Memantau SQL yang dikirim (untuk test dan diagnosis). Panggil hasilnya untuk berhenti. */
  public onQuery(listener: QueryListener): () => void {
    this.queryListeners.add(listener);
    return () => this.queryListeners.delete(listener);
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
