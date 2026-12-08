import { z } from 'zod';

export const portalEnvSchema = z.object({
  APP_PORT: z.coerce.number().int().min(1024).max(65535).default(3000),
  TENANT_TIMEZONE: z.enum(['Asia/Jakarta', 'Asia/Makassar']).default('Asia/Jakarta'),
  WEBHOOK_API_KEY: z.string().min(12, 'WEBHOOK_API_KEY minimal 12 karakter'),
});

export type PortalEnv = z.infer<typeof portalEnvSchema>;

export function validatePortalEnv(raw: Record<string, unknown>): PortalEnv {
  const res = portalEnvSchema['~standard'].validate(raw);
  if (res instanceof Promise) {
    throw new Error('Validator startup env harus berjalan sinkron.');
  }
  if ('issues' in res && res.issues) {
    const messages = res.issues.map(
      (i) => `${i.path?.map(String).join('.') || 'root'}: ${i.message}`,
    );
    throw new Error(`Validasi env gagal: ${messages.join(' | ')}`);
  }
  return (res as { value: PortalEnv }).value;
}
