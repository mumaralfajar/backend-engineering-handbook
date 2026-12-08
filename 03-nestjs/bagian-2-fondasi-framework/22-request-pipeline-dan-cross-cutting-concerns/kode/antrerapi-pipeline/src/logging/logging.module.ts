// File: antrerapi-pipeline/src/logging/logging.module.ts
import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { type DestinationStream, destination } from 'pino';
import { buildPinoOptions } from './logger-options.js';

export const LOG_DESTINATION = Symbol('LOG_DESTINATION');

// Tujuan log dijadikan provider agar test bisa menangkap baris log.
@Module({
  providers: [{ provide: LOG_DESTINATION, useFactory: () => destination(1) }],
  exports: [LOG_DESTINATION],
})
export class LogDestinationModule {}

@Module({
  imports: [
    LoggerModule.forRootAsync({
      imports: [LogDestinationModule],
      inject: [LOG_DESTINATION],
      useFactory: (stream: DestinationStream) => ({
        pinoHttp: [buildPinoOptions(process.env['LOG_LEVEL'] ?? 'info'), stream],
        // Field dari PinoLogger.assign ikut muncul di log "request completed".
        assignResponse: true,
      }),
    }),
  ],
})
export class LoggingModule {}
