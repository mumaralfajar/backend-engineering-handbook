// File: antrerapi-pipeline/src/lifecycle/lifecycle.module.ts
import {
  Controller,
  Get,
  Global,
  type MiddlewareConsumer,
  Module,
  type NestModule,
  Param,
  Query,
  UseFilters,
  UseGuards,
  UseInterceptors,
  UsePipes,
} from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import {
  TraceFilter,
  traceGuard,
  traceInterceptor,
  traceMiddleware,
  tracePipe,
} from './trace-components.js';
import { trace } from './trace.js';

@UseGuards(traceGuard('controller'))
@UseInterceptors(traceInterceptor('controller'))
@UsePipes(tracePipe('controller'))
@UseFilters(new TraceFilter('controller'))
@Controller('lifecycle')
export class LifecycleController {
  @Get(':id')
  @UseGuards(traceGuard('route'))
  @UseInterceptors(traceInterceptor('route'))
  @UsePipes(tracePipe('route'))
  @UseFilters(new TraceFilter('route'))
  inspect(
    @Param('id', tracePipe('param-id')) id: string,
    @Query('q', tracePipe('param-q')) q: string,
    @Query('boom') boom?: string,
  ): { id: string; q: string } {
    trace.push('handler');
    if (boom) {
      throw new Error('handler gagal');
    }
    return { id, q };
  }
}

@Module({ controllers: [LifecycleController] })
export class LifecycleFeatureModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(traceMiddleware('feature-module')).forRoutes('/{*splat}');
  }
}

@Global()
@Module({})
export class LifecycleGlobalModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(traceMiddleware('global-module')).forRoutes('/{*splat}');
  }
}

@Module({
  // Feature module sengaja diimpor lebih dulu daripada global module.
  imports: [LifecycleFeatureModule, LifecycleGlobalModule],
  providers: [
    { provide: APP_GUARD, useValue: traceGuard('global') },
    { provide: APP_INTERCEPTOR, useValue: traceInterceptor('global') },
    { provide: APP_PIPE, useValue: tracePipe('global') },
    { provide: APP_FILTER, useValue: new TraceFilter('global') },
  ],
})
export class LifecycleAppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(traceMiddleware('root-module')).forRoutes('/{*splat}');
  }
}
