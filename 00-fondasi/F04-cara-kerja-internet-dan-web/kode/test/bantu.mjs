// File: kode/test/bantu.mjs
import { once } from 'node:events';

// Menjalankan server di port acak dan menutupnya setelah test selesai.
export async function jalankan(t, server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections?.();
    server.close();
  });
  return `http://127.0.0.1:${server.address().port}`;
}
