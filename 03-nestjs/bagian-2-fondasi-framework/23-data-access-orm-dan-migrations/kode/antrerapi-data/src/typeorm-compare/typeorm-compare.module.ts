// File: antrerapi-data/src/typeorm-compare/typeorm-compare.module.ts
import { type DynamicModule, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TypeormServiceItemEntity } from './service-item.entity.js';
import { TypeormCatalogService } from './typeorm-catalog.service.js';
import { createTypeormPostgresOptions } from './typeorm-data-source.js';

@Module({})
export class TypeormCompareModule {
  public static forRoot(connectionString: string): DynamicModule {
    return {
      module: TypeormCompareModule,
      imports: [
        TypeOrmModule.forRoot(createTypeormPostgresOptions(connectionString)),
        TypeOrmModule.forFeature([TypeormServiceItemEntity]),
      ],
      providers: [TypeormCatalogService],
      exports: [TypeormCatalogService],
    };
  }
}
