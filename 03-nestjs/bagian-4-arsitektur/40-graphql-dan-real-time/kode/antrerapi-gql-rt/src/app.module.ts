import { Module } from '@nestjs/common';
import { GqlRtController } from './gql-rt.controller.js';
import { GqlRtService } from './gql-rt.service.js';

@Module({
  controllers: [GqlRtController],
  providers: [GqlRtService],
})
export class AppModule {}
