export type SatuanWaktu = "MENIT" | "JAM";

function assertSatuanMustahil(satuan: never): never {
  throw new TypeError(`Satuan tidak dikenal: ${String(satuan)}`);
}

export function parseDurasiKeMenit(nilaiMentah: unknown, satuan: SatuanWaktu): number {
  let angka: number;
  if (typeof nilaiMentah === "number") {
    angka = nilaiMentah;
  } else if (typeof nilaiMentah === "string" && nilaiMentah.trim() !== "") {
    angka = Number(nilaiMentah.trim());
  } else {
    throw new TypeError("Nilai durasi wajib berupa angka atau string numerik.");
  }

  if (!Number.isSafeInteger(angka) || angka <= 0) {
    throw new RangeError("Durasi wajib berupa bilangan bulat positif.");
  }

  switch (satuan) {
    case "MENIT":
      return angka;
    case "JAM":
      return angka * 60;
    default:
      return assertSatuanMustahil(satuan);
  }
}
