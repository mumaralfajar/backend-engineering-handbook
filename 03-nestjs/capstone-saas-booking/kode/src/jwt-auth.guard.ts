import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

export interface CapstoneJwtUser {
  sub: string;
  tenantId: string;
  role?: string;
}

export interface CapstoneJwtRequest {
  headers: Record<string, string | string[] | undefined>;
  user?: CapstoneJwtUser;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(@Inject(JwtService) private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<CapstoneJwtRequest>();
    const rawAuth = req.headers.authorization;
    const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        type: 'https://antrerapi.test/errors/unauthorized',
        title: 'Unauthorized',
        status: HttpStatus.UNAUTHORIZED,
        detail: 'Bearer JWT wajib disertakan.',
      });
    }

    const token = authHeader.slice('Bearer '.length).trim();
    try {
      const payload = await this.jwtService.verifyAsync<CapstoneJwtUser>(token);
      req.user = {
        sub: payload.sub,
        tenantId: payload.tenantId,
        role: payload.role,
      };
      return true;
    } catch {
      throw new UnauthorizedException({
        type: 'https://antrerapi.test/errors/invalid-token',
        title: 'Unauthorized',
        status: HttpStatus.UNAUTHORIZED,
        detail: 'JWT tidak valid atau kedaluwarsa.',
      });
    }
  }
}
