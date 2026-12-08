// File: antrerapi-di/src/app.module.ts
import { Module } from '@nestjs/common';
import { NotifierModule } from './notifier/notifier.module.js';
import { PolicyModule } from './policy/policy.module.js';
import { DiController, ScopeModule } from './scope/scope.module.js';
import { PORTAL_LABEL_TOKEN } from './tokens.js';

@Module({
  imports: [
    NotifierModule,
    PolicyModule.forRootAsync({
      imports: [NotifierModule],
      inject: [PORTAL_LABEL_TOKEN],
      useFactory: (portalLabel: string) => ({
        environmentLabel: `${portalLabel} (Dynamic Async)`,
        platformFeePct: 5n,
        minBookingIdr: 50000n,
      }),
    }),
    ScopeModule,
  ],
  controllers: [DiController],
})
export class AppModule {}
