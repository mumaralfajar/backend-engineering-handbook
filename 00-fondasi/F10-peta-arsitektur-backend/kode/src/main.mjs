// File: src/main.mjs
import { readConfig } from './config.mjs';
import { createDraftServer } from './draft-server.mjs';
import { createDraftStore } from './draft-store.mjs';

const { port, instanceName } = readConfig(process.env);

// Sengaja stateful: setiap proses membuat store-nya sendiri.
const server = createDraftServer({ instanceName, store: createDraftStore() });

server.listen(port, '127.0.0.1', () => {
  // Log ditulis ke stdout; platform yang mengumpulkannya.
  console.log(JSON.stringify({ level: 'info', msg: 'server siap', instanceName, port }));
});
