// File: kode/tcp-udp.mjs
// Apa yang terjadi saat mengirim ke port yang tidak ada pendengarnya?
import net from 'node:net';
import dgram from 'node:dgram';
import { once } from 'node:events';

// Minta OS memilih port kosong, lalu tutup lagi supaya pasti tidak ada pendengar.
const sementara = net.createServer().listen(0, '127.0.0.1');
await once(sementara, 'listening');
const { port } = sementara.address();
sementara.close();
await once(sementara, 'close');

// TCP: harus membuat koneksi dulu, jadi kegagalan langsung ketahuan.
const tcp = net.connect(port, '127.0.0.1');
try {
  await once(tcp, 'connect');
  console.log('TCP: terhubung');
} catch (error) {
  console.log(`TCP: gagal (${error.code})`);
}
tcp.destroy();

// UDP: langsung kirim tanpa koneksi. "Terkirim" tidak berarti diterima.
const udp = dgram.createSocket('udp4');
udp.send('halo', port, '127.0.0.1', (error) => {
  console.log(error ? `UDP: gagal (${error.code})` : 'UDP: terkirim, tanpa tahu apakah diterima');
  udp.close();
});
