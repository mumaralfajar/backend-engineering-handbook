// File: antrerapi-pipeline/src/http/configure-app.ts
import type { INestApplication } from '@nestjs/common';
import { Logger } from 'nestjs-pino';
import { assignRequestId } from '../context/request-id.js';
import { buildCorsOptions, parseAllowedOrigins } from './cors.js';

// Dipakai main.ts dan test e2e agar keduanya menjalankan pipeline yang sama.
export function configureApp(app: INestApplication): void {
  app.useLogger(app.get(Logger));
  // Urutan penting: request ID dipasang sebelum CORS agar preflight juga memilikinya.
  app.use(assignRequestId);
  app.enableCors(buildCorsOptions(parseAllowedOrigins(process.env['CORS_ORIGINS'])));
}
