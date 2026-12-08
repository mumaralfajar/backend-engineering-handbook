// File: antrerapi-pipeline/src/http/cors.ts
import type { INestApplication } from '@nestjs/common';

type CorsOptions = NonNullable<Parameters<INestApplication['enableCors']>[0]>;

const DEFAULT_ORIGINS = 'http://localhost:5173,https://salon-melati.antrerapi.test';

export function parseAllowedOrigins(raw: string | undefined): string[] {
  const origins = (raw ?? DEFAULT_ORIGINS)
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin !== '');

  for (const origin of origins) {
    // Origin browser memakai skema http/https + host + port, tanpa path dan tanpa garis miring di akhir.
    // Wildcard seperti https://*.antrerapi.test lolos URL.canParse, tetapi tidak pernah cocok.
    if (origin.includes('*') || !URL.canParse(origin)) {
      throw new Error(`CORS_ORIGINS berisi origin tidak valid: ${origin}`);
    }
    const parsed = new URL(origin);
    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.origin !== origin) {
      throw new Error(`CORS_ORIGINS berisi origin tidak valid: ${origin}`);
    }
  }
  return origins;
}

export function buildCorsOptions(origins: string[]): CorsOptions {
  return {
    origin: origins,
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'X-Tenant', 'X-Request-Id'],
    // Tanpa ini JavaScript di browser tidak bisa membaca header X-Request-Id.
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
  };
}
