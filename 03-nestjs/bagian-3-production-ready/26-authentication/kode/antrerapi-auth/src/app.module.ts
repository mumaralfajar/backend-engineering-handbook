import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { PasswordHasher } from './password.hasher.js';
import { CLOCK, JWT_SECRET, TokenService } from './token.service.js';

@Module({
  controllers: [AuthController],
  providers: [
    PasswordHasher,
    TokenService,
    AuthService,
    {
      provide: CLOCK,
      useValue: () => new Date(),
    },
    {
      provide: JWT_SECRET,
      useValue: 'dev-secret-antrerapi-256bit-key-example',
    },
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
  ],
})
export class AppModule {}
