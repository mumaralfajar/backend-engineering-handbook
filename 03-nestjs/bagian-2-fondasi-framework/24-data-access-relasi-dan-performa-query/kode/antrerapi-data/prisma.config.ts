// File: antrerapi-data/prisma.config.ts
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'node dist/prisma/seed.js',
  },
  datasource: {
    url:
      process.env.DATABASE_URL ??
      'postgresql://postgres:placeholder@localhost:5432/belajar?schema=m24_demo',
  },
});
