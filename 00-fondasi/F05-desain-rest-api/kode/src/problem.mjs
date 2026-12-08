// File: src/problem.mjs
// Satu tempat untuk membentuk error, supaya semua endpoint memakai format yang sama (RFC 9457).

export class ProblemError extends Error {
  constructor(status, slug, title, detail, { extensions = {}, headers = {} } = {}) {
    super(detail);
    this.status = status;
    this.slug = slug;
    this.title = title;
    this.detail = detail;
    this.extensions = extensions;
    this.headers = headers;
  }
}

export function sendProblem(res, problem, instance) {
  const body = {
    type: `https://api.example.com/problems/${problem.slug}`,
    title: problem.title,
    status: problem.status,
    detail: problem.detail,
    instance,
    ...problem.extensions,
  };
  res.writeHead(problem.status, {
    'Content-Type': 'application/problem+json',
    ...problem.headers,
  });
  res.end(JSON.stringify(body));
}

export const notFound = (what) =>
  new ProblemError(404, 'not-found', 'Resource tidak ditemukan', `${what} tidak ditemukan.`);

export const badQuery = (detail) =>
  new ProblemError(400, 'invalid-query', 'Query parameter tidak valid', detail);

export const validationFailed = (errors) =>
  new ProblemError(422, 'validation-failed', 'Data tidak lolos validasi',
    'Perbaiki field yang disebut di errors, lalu kirim ulang.', { extensions: { errors } });
