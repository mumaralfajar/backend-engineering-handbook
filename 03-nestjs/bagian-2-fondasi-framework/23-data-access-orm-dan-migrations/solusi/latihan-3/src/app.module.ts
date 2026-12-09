// File: solusi/latihan-3/src/app.module.ts
import { type DynamicModule, Module } from '@nestjs/common';
import { OutletController } from './outlet.controller.js';
import { LATIHAN3_DB_URL, Latihan3PrismaService } from './prisma.service.js';

@Module({})
export class Latihan3AppModule {
  public static forRoot(databaseUrl: string): DynamicModule {
    return {
      module: Latihan3AppModule,
      controllers: [OutletController],
      providers: [
        { provide: LATIHAN3_DB_URL, useValue: databaseUrl },
        Latihan3PrismaService,
      ],
    };
  }
}
