// File: antrerapi-config/src/config/security.config.ts
import { registerAs } from '@nestjs/config';
import { validateEnv } from './env.schema.js';

export interface SecurityConfigValues {
  readonly webhookSecret: string;
  readonly publicOrigin: string;
}

export const securityConfig = registerAs('security', (): SecurityConfigValues => {
  const parsed = validateEnv(process.env);
  return {
    webhookSecret: parsed.ANTRERAPI_WEBHOOK_SECRET,
    publicOrigin: parsed.ANTRERAPI_PUBLIC_ORIGIN,
  };
});
