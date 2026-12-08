// File: src/round-robin.mjs
// Peniru load balancer: setiap panggilan memberi target berikutnya secara bergiliran.
export function createRoundRobin(targets) {
  let next = 0;
  return () => targets[next++ % targets.length];
}

export function listen(server) {
  return new Promise((resolve) => {
    // Port 0 berarti OS memilihkan port kosong.
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`));
  });
}
