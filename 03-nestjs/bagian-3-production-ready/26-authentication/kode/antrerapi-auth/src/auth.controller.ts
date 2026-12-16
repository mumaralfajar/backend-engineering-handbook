import { Body, Controller, Get, Inject, Post, Req } from '@nestjs/common';
import { z } from 'zod';
import type { AuthenticatedRequest } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { Public } from './public.decorator.js';

const LoginSchema = z.object({
  email: z.email(),
  password: z.string().min(8),
  tenantId: z.string().min(1).optional(),
});

const RefreshSchema = z.object({
  refreshToken: z.string().min(1),
});

const SwitchTenantSchema = z.object({
  tenantId: z.string().min(1),
});

@Controller('v1/auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  login(@Body() body: unknown) {
    const parsed = LoginSchema.parse(body);
    return this.authService.login(parsed.email, parsed.password, parsed.tenantId);
  }

  @Public()
  @Post('refresh')
  refresh(@Body() body: unknown) {
    const parsed = RefreshSchema.parse(body);
    return this.authService.refresh(parsed.refreshToken);
  }

  @Post('switch-tenant')
  switchTenant(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = SwitchTenantSchema.parse(body);
    return this.authService.switchTenant(req.user!.sub, parsed.tenantId);
  }

  @Get('me')
  me(@Req() req: AuthenticatedRequest) {
    return {
      userId: req.user!.sub,
      email: req.user!.email,
      tenantId: req.user!.tenantId,
      role: req.user!.role,
    };
  }
}
