// File: src/config.mjs
// Konfigurasi dibaca dari environment variable dan divalidasi saat start.
export function readConfig(env) {
  const port = Number(env.PORT ?? '3000');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT tidak valid: "${env.PORT}"`);
  }
  return { port, instanceName: env.INSTANCE_NAME ?? `instance-${port}` };
}
