// File: kode/src/tls-info.js
// Membuka koneksi TLS ke sebuah host dan menampilkan hasil negosiasinya.
import { connect } from 'node:tls';

const host = process.argv[2] ?? 'example.com';

const socket = connect({ host, port: 443, servername: host }, () => {
  const certificate = socket.getPeerCertificate();
  console.log('protocol  :', socket.getProtocol());
  console.log('cipher    :', socket.getCipher().name);
  console.log('subject   :', certificate.subject.CN);
  console.log('issuer    :', certificate.issuer.O);
  console.log('berlaku   :', certificate.valid_from, '-', certificate.valid_to);
  socket.end();
});

socket.setTimeout(10_000, () => socket.destroy(new Error('timeout')));
socket.on('error', (error) => {
  console.error('koneksi gagal:', error.code ?? error.message);
  process.exitCode = 1;
});
