// File: kode/src/check-config.js
import { requireSecret } from './config.js';

try {
  const secret = requireSecret(process.env, 'JWT_SECRET');
  // Yang boleh dicetak hanya fakta tentang secret, bukan nilainya.
  console.log(`JWT_SECRET terbaca (${Buffer.byteLength(secret)} byte)`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
