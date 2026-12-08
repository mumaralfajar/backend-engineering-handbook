// File: antrerapi-pipeline/test/logger-options.spec.ts
import { createServer } from 'node:http';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { buildPinoOptions } from '../src/logging/logger-options.js';

describe('Opsi pino-http', () => {
  it('menyensor set-cookie pada response', async () => {
    const lines: string[] = [];
    const logHttp = pinoHttp(buildPinoOptions('info'), {
      write: (line: string) => lines.push(line),
    });
    const server = createServer((req, res) => {
      logHttp(req, res);
      res.setHeader('Set-Cookie', 'session=rahasia-contoh');
      res.end();
    });

    await request(server).get('/').expect(200);
    await vi.waitFor(() => expect(lines).toHaveLength(1));

    expect(lines[0]).not.toContain('rahasia-contoh');
    expect(JSON.parse(lines[0] ?? '{}')).toMatchObject({
      res: { headers: { 'set-cookie': '[REDACTED]' } },
    });
  });
});
