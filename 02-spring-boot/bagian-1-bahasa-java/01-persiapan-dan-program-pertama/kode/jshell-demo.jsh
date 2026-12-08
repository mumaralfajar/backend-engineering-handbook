// File: jshell-demo.jsh
// Skrip contoh untuk sesi interaktif JShell (Java 25).
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.ZoneId;

var pokok = new BigDecimal("10000000");
var bungaTahunan = new BigDecimal("0.0365");
var bungaHarian = pokok.multiply(bungaTahunan).divide(new BigDecimal("365"), 2, RoundingMode.HALF_UP);
IO.println("Bunga harian (10jt @ 3.65%/thn): Rp " + bungaHarian.toPlainString());
IO.println("Zona WIB sekarang: " + Instant.now().atZone(ZoneId.of("Asia/Jakarta")));
/exit
