// File: antrerapi-data/src/main.ts
import 'dotenv/config';
import { createApp } from './create-app.js';

async function bootstrap(): Promise<void> {
  const app = await createApp();
  const port = Number(process.env.PORT ?? '3000');
  await app.listen(port);
}

void bootstrap();
