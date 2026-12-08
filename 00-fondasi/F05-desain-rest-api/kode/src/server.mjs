// File: src/server.mjs
import { createApp } from './app.mjs';

const port = Number(process.env.PORT ?? 3000);

createApp().listen(port, '127.0.0.1', () => {
  console.log(`API jalan di http://localhost:${port}/v1/products (Ctrl+C untuk berhenti)`);
});
