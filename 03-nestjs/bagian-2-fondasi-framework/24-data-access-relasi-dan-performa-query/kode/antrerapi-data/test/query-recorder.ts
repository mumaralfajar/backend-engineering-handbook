// File: antrerapi-data/test/query-recorder.ts
import type { PrismaService } from '../src/prisma/prisma.service.js';

export interface RecordedQuery {
  sql: string;
  params: unknown[];
}

/** Menjalankan work dan mengembalikan semua SQL yang dikirim Prisma selama itu. */
export async function recordQueries(
  prisma: Pick<PrismaService, 'onQuery'>,
  work: () => Promise<unknown>,
): Promise<RecordedQuery[]> {
  const recorded: RecordedQuery[] = [];
  const stop = prisma.onQuery((event) => {
    recorded.push({ sql: event.query, params: JSON.parse(event.params) as unknown[] });
  });
  try {
    await work();
  } finally {
    stop();
  }
  return recorded;
}
