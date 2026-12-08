// File: test/draft-server.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { createDraftServer } from '../src/draft-server.mjs';
import { createDraftStore } from '../src/draft-store.mjs';
import { listen } from '../src/round-robin.mjs';

async function startPair(t, storeA, storeB) {
  const servers = [
    createDraftServer({ instanceName: 'A', store: storeA }),
    createDraftServer({ instanceName: 'B', store: storeB }),
  ];
  t.after(() => servers.forEach((server) => server.close()));
  return Promise.all(servers.map(listen));
}

const addService = (base, service) =>
  fetch(`${base}/drafts/d1`, { method: 'POST', body: JSON.stringify({ service }) });
const readServices = async (base) => (await (await fetch(`${base}/drafts/d1`)).json()).services;

test('stateful: instance B tidak melihat data yang ditulis ke A', async (t) => {
  const [a, b] = await startPair(t, createDraftStore(), createDraftStore());
  await addService(a, 'potong-rambut');
  assert.deepEqual(await readServices(b), []);
});

test('stateless: instance mana pun melihat data yang sama', async (t) => {
  const store = createDraftStore();
  const [a, b] = await startPair(t, store, store);
  await addService(a, 'potong-rambut');
  await addService(b, 'creambath');
  assert.deepEqual(await readServices(a), ['potong-rambut', 'creambath']);
});

test('body bukan JSON dibalas 400', async (t) => {
  const store = createDraftStore();
  const [a] = await startPair(t, store, store);
  const res = await fetch(`${a}/drafts/d1`, { method: 'POST', body: 'bukan json' });
  assert.equal(res.status, 400);
});
