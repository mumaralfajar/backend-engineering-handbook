// File: solusi/latihan-1/rute.mjs
export const rute = [
  { lama: 'GET /getAllBooks', method: 'GET', path: '/v1/books', sukses: 200 },
  { lama: 'POST /createBook', method: 'POST', path: '/v1/books', sukses: 201 },
  { lama: 'GET /book?id=7', method: 'GET', path: '/v1/books/{bookId}', sukses: 200 },
  { lama: 'POST /updateBookTitle', method: 'PATCH', path: '/v1/books/{bookId}', sukses: 200 },
  { lama: 'GET /deleteBook?id=7', method: 'DELETE', path: '/v1/books/{bookId}', sukses: 204 },
  { lama: 'GET /Members/7/Loan_History', method: 'GET', path: '/v1/members/{memberId}/loans', sukses: 200 },
  { lama: 'POST /returnBook', method: 'POST', path: '/v1/loans/{loanId}/returns', sukses: 201 },
];
