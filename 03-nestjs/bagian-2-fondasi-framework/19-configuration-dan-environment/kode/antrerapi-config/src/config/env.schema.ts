// File: antrerapi-config/src/config/env.schema.ts
import { z } from 'zod';

export interface StandardSchemaFailure {
  readonly message: string;
  readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }>;
}

export interface StandardSchemaLike<Output> {
  readonly '~standard': {
    readonly validate: (
      value: unknown,
    ) =>
      | { readonly value: Output; readonly issues?: undefined }
      | { readonly issues: ReadonlyArray<StandardSchemaFailure> }
      | Promise<unknown>;
  };
}

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1024).max(65535).default(3019),
    ANTRERAPI_DEFAULT_TENANT: z
      .enum(['salon-melati', 'studio-senja'])
      .default('salon-melati'),
    ANTRERAPI_PLATFORM_FEE_PCT: z.coerce.number().int().min(0).max(50).default(5),
    ANTRERAPI_MIN_BOOKING_IDR: z
      .string()
      .regex(/^\d+$/, 'ANTRERAPI_MIN_BOOKING_IDR wajib berupa bilangan bulat IDR')
      .default('50000')
      .refine((val) => BigInt(val) >= 10000n, {
        message: 'ANTRERAPI_MIN_BOOKING_IDR minimal 10000 IDR',
      }),
    ANTRERAPI_WEBHOOK_SECRET: z
      .string()
      .min(16, 'ANTRERAPI_WEBHOOK_SECRET minimal 16 karakter'),
    ANTRERAPI_PUBLIC_ORIGIN: z
      .string()
      .url('ANTRERAPI_PUBLIC_ORIGIN wajib berupa URL valid')
      .default('http://localhost:3019'),
  })
  .superRefine((env, ctx) => {
    if (
      env.NODE_ENV === 'production' &&
      !env.ANTRERAPI_PUBLIC_ORIGIN.startsWith('https://')
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['ANTRERAPI_PUBLIC_ORIGIN'],
        message: 'ANTRERAPI_PUBLIC_ORIGIN wajib HTTPS di lingkungan production',
      });
    }
  });

export type ValidatedEnv = z.infer<typeof envSchema>;

function formatPath(
  path: StandardSchemaFailure['path'],
): string {
  if (!path || path.length === 0) {
    return '(root)';
  }
  return path
    .map((segment) =>
      typeof segment === 'object' && segment !== null && 'key' in segment
        ? String(segment.key)
        : String(segment),
    )
    .join('.');
}

export function validateWithStandardSchema<Output>(
  schema: StandardSchemaLike<Output>,
  input: unknown,
): Output {
  const result = schema['~standard'].validate(input);
  if (result instanceof Promise) {
    throw new Error('Validasi environment di startup NestJS harus sinkron.');
  }
  if ('issues' in result && result.issues) {
    const details = result.issues
      .map((issue) => `${formatPath(issue.path)}: ${issue.message}`)
      .join('; ');
    throw new Error(`Konfigurasi environment tidak valid: ${details}`);
  }
  return (result as { readonly value: Output }).value;
}

export function validateEnv(rawConfig: Record<string, unknown>): ValidatedEnv {
  return validateWithStandardSchema(envSchema, rawConfig);
}
