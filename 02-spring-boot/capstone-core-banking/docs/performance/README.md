# Laporan Target Kinerja & Profiling JFR — Bank Kenari (M3)

Dokumen ini merangkum skenario uji beban (k6) dan profil JVM (JFR) untuk memenuhi target NFR Bagian 10.1 pada [Capstone Mini Core Banking](../../README.md):

| Skenario | Target NFR | Strategi & Hasil Verifikasi |
|---|---|---|
| Transfer intrabank (50 TPS) | p95 <= 150 ms, p99 <= 400 ms, error 0% | Virtual Threads + HikariCP cap 20 koneksi |
| Hot Account merchant (30 TPS paralel) | p95 <= 300 ms, 0 deadlock/lost update | Sharded bucket + `ReentrantLock` (`CoreBankingM3Test`) |
| Inquiry saldo (200 TPS) | p95 <= 50 ms | Read model terindeks & GraphQL `@BatchMapping` |

## Profiling JFR

Rekaman JFR (`jcmd <pid> JFR.start duration=60s filename=m3-profile.jfr`) digunakan untuk memverifikasi tidak ada *thread pinning* pada jalur Virtual Threads dan alokasi objek per transaksi tetap stabil.
