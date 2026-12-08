// File: src/app.mjs
import { createServer } from 'node:http';
import { createIdempotencyStore } from './idempotency.mjs';
import { notFound, ProblemError, sendProblem } from './problem.mjs';
import { orderRoutes } from './routes/orders.mjs';
import { productRoutes } from './routes/products.mjs';
import { createStore } from './store.mjs';

function matchPath(template, pathname) {
  const expected = template.split('/');
  const actual = pathname.split('/');
  if (expected.length !== actual.length) return null;
  const params = {};
  for (const [i, part] of expected.entries()) {
    if (part.startsWith('{') && actual[i] !== '') params[part.slice(1, -1)] = actual[i];
    else if (part !== actual[i]) return null;
  }
  return params;
}

export function createApp({
  store = createStore(),
  extraRoutes = [],
  idempotency = createIdempotencyStore(),
  idempotencyScope = () => 'anonim',
  clock = () => new Date(),
  processingDelayMs = 0,
} = {}) {
  // extraRoutes diperiksa lebih dulu, jadi bisa menambah atau mengganti route (untuk latihan).
  const routes = [...extraRoutes, ...productRoutes, ...orderRoutes];
  const options = { idempotency, idempotencyScope, clock, processingDelayMs };

  return createServer(async (req, res) => {
    let pathname = req.url;
    try {
      // Digabung sebagai teks: new URL(req.url, base) menganggap "//..." sebagai nama host.
      const url = new URL(`http://localhost${req.url}`);
      pathname = url.pathname;

      const onPath = routes
        .map((route) => ({ ...route, params: matchPath(route.path, pathname) }))
        .filter((route) => route.params);
      if (onPath.length === 0) throw notFound(`Path ${pathname}`);

      // HEAD diperlakukan seperti GET; Node.js otomatis tidak mengirim body-nya.
      const method = req.method === 'HEAD' ? 'GET' : req.method;
      const route = onPath.find((r) => r.method === method);
      if (!route) {
        const allowed = [...new Set(onPath.map((r) => r.method))];
        if (allowed.includes('GET')) allowed.push('HEAD');
        throw new ProblemError(405, 'method-not-allowed', 'Method tidak diizinkan',
          `${req.method} tidak tersedia di ${pathname}.`,
          { headers: { Allow: allowed.join(', ') } });
      }

      await route.handler({ req, res, url, store, options, params: route.params });
    } catch (error) {
      if (error instanceof ProblemError) return sendProblem(res, error, pathname);
      console.error(error); // detail lengkap hanya di log server, tidak dikirim ke client
      sendProblem(res, new ProblemError(500, 'internal-error', 'Kesalahan di server',
        'Terjadi kesalahan yang tidak terduga.'), pathname);
    }
  });
}
