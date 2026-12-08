import { Controller, Get, Injectable, Module, type DynamicModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { z } from 'zod';

export const prodGuardSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PUBLIC_ORIGIN: z.string().url(),
    WEBHOOK_SECRET: z.string().min(8),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') {
      return;
    }
    if (!env.PUBLIC_ORIGIN.startsWith('https://')) {
      ctx.addIssue({
        code: 'custom',
        path: ['PUBLIC_ORIGIN'],
        message: 'Production wajib memakai https:// pada PUBLIC_ORIGIN',
      });
    }
    if (env.WEBHOOK_SECRET.length < 32) {
      ctx.addIssue({
        code: 'custom',
        path: ['WEBHOOK_SECRET'],
        message: 'Production mensyaratkan WEBHOOK_SECRET minimal 32 karakter',
      });
    }
  });

export function validateProdGuard(raw: Record<string, unknown>) {
  const result = prodGuardSchema['~standard'].validate(raw);
  if (result instanceof Promise) {
    throw new Error('Validator startup env harus sinkron.');
  }
  if ('issues' in result && result.issues) {
    const details = result.issues
      .map((i) => `${i.path?.map(String).join('.') || 'root'}: ${i.message}`)
      .join('; ');
    throw new Error(`Guard startup gagal: ${details}`);
  }
  return (result as { value: z.infer<typeof prodGuardSchema> }).value;
}

@Injectable()
export class GuardStatusService {
  private readonly cfg: ConfigService;

  public constructor(cfg: ConfigService) {
    this.cfg = cfg;
  }

  public status() {
    return {
      env: this.cfg.get<string>('NODE_ENV'),
      origin: this.cfg.get<string>('PUBLIC_ORIGIN'),
      secretReady: (this.cfg.get<string>('WEBHOOK_SECRET') ?? '').length >= 8,
    };
  }
}

@Controller('api/v1/guard')
export class GuardController {
  private readonly svc: GuardStatusService;

  public constructor(svc: GuardStatusService) {
    this.svc = svc;
  }

  @Get('status')
  public getStatus() {
    return this.svc.status();
  }
}

@Module({})
export class GuardAppModule {
  public static async register(): Promise<DynamicModule> {
    return {
      module: GuardAppModule,
      imports: [
        await ConfigModule.forRoot({
          ignoreEnvFile: true,
          validate: validateProdGuard,
        }),
      ],
      controllers: [GuardController],
      providers: [GuardStatusService],
    };
  }
}
