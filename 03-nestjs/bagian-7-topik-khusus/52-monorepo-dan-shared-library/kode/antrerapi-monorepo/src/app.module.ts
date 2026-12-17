import { Module } from '@nestjs/common';
import { MonorepoGraphService } from './monorepo-graph.service.js';
import { MonorepoController } from './monorepo.controller.js';

@Module({
  controllers: [MonorepoController],
  providers: [MonorepoGraphService],
  exports: [MonorepoGraphService],
})
export class AppModule {}
