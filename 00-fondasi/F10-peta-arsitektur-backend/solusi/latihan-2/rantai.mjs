// File: rantai.mjs
// Panggilan sync berurutan: semua harus hidup, dan waktunya dijumlahkan.
export function hitungRantai(services) {
  return {
    availability: services.reduce((total, s) => total * s.availability, 1),
    latencyMs: services.reduce((total, s) => total + s.latencyMs, 0),
  };
}

export function menitGangguan(availability, hari = 30) {
  return (1 - availability) * hari * 24 * 60;
}
