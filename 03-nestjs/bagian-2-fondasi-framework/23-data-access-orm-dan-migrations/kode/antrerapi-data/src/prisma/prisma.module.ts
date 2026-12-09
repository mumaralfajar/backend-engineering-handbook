// File: antrerapi-data/src/prisma/prisma.module.ts
import { type DynamicModule, Global, Module } from '@nestjs/common';
import { DATABASE_URL_TOKEN } from './prisma.constants.js';
import { PrismaService } from './prisma.service.js';

@Global()
@Module({})
export class PrismaModule {
  public static forRoot(databaseUrl?: string): DynamicModule {
    return {
      module: PrismaModule,
      providers: [
        {
          provide: DATABASE_URL_TOKEN,
          useValue: databaseUrl,
        },
        PrismaService,
      ],
      exports: [PrismaService],
    };
  }
}
