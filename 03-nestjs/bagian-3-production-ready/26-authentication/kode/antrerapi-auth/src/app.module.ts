import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { PasswordHasher } from './password.hasher.js';
import { CLOCK, TokenService } from './token.service.js';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? 'dev-only-antrerapi-auth-secret-32b!',
    }),
  ],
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
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
  ],
})
export class AppModule {}
