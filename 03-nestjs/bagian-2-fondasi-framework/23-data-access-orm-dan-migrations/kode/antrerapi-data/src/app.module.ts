// File: antrerapi-data/src/app.module.ts
import { type DynamicModule, Module } from '@nestjs/common';
import { CatalogModule } from './catalog/catalog.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({})
export class AppModule {
  public static forRoot(databaseUrl?: string): DynamicModule {
    return {
      module: AppModule,
      imports: [PrismaModule.forRoot(databaseUrl), CatalogModule],
    };
  }
}
