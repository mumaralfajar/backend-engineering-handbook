// File: src/draft-server.mjs
import { createServer } from 'node:http';

// Store diterima dari luar, sehingga server tidak peduli di mana data disimpan.
export function createDraftServer({ instanceName, store }) {
  return createServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ instance: instanceName, ...body }));
    };

    const match = req.url.match(/^\/drafts\/([\w-]+)$/);
    if (!match) return send(404, { error: 'route tidak ditemukan' });
    const draftId = match[1];

    if (req.method === 'GET') {
      return send(200, { services: await store.get(draftId) });
    }

    if (req.method === 'POST') {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      let service;
      try {
        service = JSON.parse(raw).service;
      } catch {
        return send(400, { error: 'body harus JSON' });
      }
      if (typeof service !== 'string' || service === '') {
        return send(400, { error: 'field "service" wajib diisi' });
      }
      return send(200, { services: await store.append(draftId, service) });
    }

    return send(405, { error: 'method tidak didukung' });
  });
}
