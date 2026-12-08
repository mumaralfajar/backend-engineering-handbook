// File: src/demo-stateless.mjs
import { createDraftServer } from './draft-server.mjs';
import { createDraftStore } from './draft-store.mjs';
import { createRoundRobin, listen } from './round-robin.mjs';

async function run(title, storeA, storeB) {
  const servers = [
    createDraftServer({ instanceName: 'A', store: storeA }),
    createDraftServer({ instanceName: 'B', store: storeB }),
  ];
  const pick = createRoundRobin(await Promise.all(servers.map(listen)));

  console.log(`\n== ${title}`);
  for (const service of ['potong-rambut', 'creambath']) {
    const res = await fetch(`${pick()}/drafts/d1`, {
      method: 'POST',
      body: JSON.stringify({ service }),
    });
    const body = await res.json();
    console.log(`POST ${service} -> ${body.instance}: ${body.services.join(', ')}`);
  }
  for (let i = 0; i < 2; i++) {
    const body = await (await fetch(`${pick()}/drafts/d1`)).json();
    console.log(`GET draf -> ${body.instance}: ${body.services.join(', ')}`);
  }

  for (const server of servers) server.close();
}

await run('Stateful: store di memory tiap instance', createDraftStore(), createDraftStore());

const sharedStore = createDraftStore();
await run('Stateless: store dipakai bersama', sharedStore, sharedStore);
