import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

export interface KasirInput {
  readonly pelanggan: string;
  readonly paket: string;
  readonly tarifRupiahRaw: unknown;
  readonly diskonPersenRaw: unknown;
  readonly waktuUtcIso: string;
}

export interface StrukKasir {
  readonly pelanggan: string;
  readonly paket: string;
  readonly subtotalSen: number;
  readonly diskonPersen: number;
  readonly ppnSen: number;
  readonly totalAkhirSen: number;
  readonly jadwalWib: string;
}

const FORMATTER_WIB = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  dateStyle: "medium",
  timeStyle: "short",
});

export function hitungStrukKasir(input: KasirInput): StrukKasir {
  const pelanggan = input.pelanggan.trim();
  const paket = input.paket.trim();
  if (pelanggan === "" || paket === "") {
    throw new TypeError("Nama pelanggan dan nama paket wajib diisi.");
  }

  const tarifRupiah =
    typeof input.tarifRupiahRaw === "number"
      ? input.tarifRupiahRaw
      : typeof input.tarifRupiahRaw === "string" && input.tarifRupiahRaw.trim() !== ""
        ? Number(input.tarifRupiahRaw.trim())
        : Number.NaN;

  if (!Number.isSafeInteger(tarifRupiah) || tarifRupiah <= 0) {
    throw new RangeError("Tarif rupiah harus bilangan bulat positif.");
  }

  let diskonPersen = 0;
  if (input.diskonPersenRaw !== undefined && String(input.diskonPersenRaw).trim() !== "") {
    const parsedDiskon = Number(String(input.diskonPersenRaw).trim());
    if (!Number.isInteger(parsedDiskon) || parsedDiskon < 0 || parsedDiskon > 50) {
      throw new RangeError("Diskon persen wajib bilangan bulat antara 0 sampai 50.");
    }
    diskonPersen = parsedDiskon;
  }

  const tanggalUtc = new Date(input.waktuUtcIso);
  if (Number.isNaN(tanggalUtc.getTime())) {
    throw new RangeError("Timestamp UTC tidak valid.");
  }

  const subtotalSen = tarifRupiah * 100;
  const potonganSen = Math.trunc((subtotalSen * diskonPersen) / 100);
  const dppSen = subtotalSen - potonganSen;
  const ppnSen = Math.trunc((dppSen * 11) / 100);
  const totalAkhirSen = dppSen + ppnSen;

  return {
    pelanggan,
    paket,
    subtotalSen,
    diskonPersen,
    ppnSen,
    totalAkhirSen,
    jadwalWib: `${FORMATTER_WIB.format(tanggalUtc)} WIB`,
  };
}

export function formatStrukTeks(struk: StrukKasir): string {
  const formatRp = (sen: number): string =>
    `Rp ${Math.trunc(sen / 100).toLocaleString("id-ID")}`;

  return `=== Struk Booking · studio-senja-rekaan ===
Pelanggan : ${struk.pelanggan}
Paket     : ${struk.paket}
Jadwal    : ${struk.jadwalWib}
Subtotal  : ${formatRp(struk.subtotalSen)} (Diskon ${struk.diskonPersen}%)
PPN 11%   : ${formatRp(struk.ppnSen)}
Total     : ${formatRp(struk.totalAkhirSen)}`;
}

async function jalankanCli(): Promise<void> {
  const args = process.argv.slice(2);
  let input: KasirInput;

  if (args.length >= 3) {
    input = {
      pelanggan: args[0],
      paket: args[1],
      tarifRupiahRaw: args[2],
      diskonPersenRaw: args[3],
      waktuUtcIso: args[4] ?? "2026-12-10T05:00:00Z",
    };
  } else {
    const rl = createInterface({ input: stdin, output: stdout });
    try {
      let pelanggan = "";
      let paket = "";
      let tarifRupiahRaw = "";
      let diskonPersenRaw = "";
      let waktuUtcRaw = "";

      if (stdin.isTTY) {
        pelanggan = await rl.question("Pelanggan : ");
        paket = await rl.question("Paket     : ");
        tarifRupiahRaw = await rl.question("Tarif Rp  : ");
        diskonPersenRaw = await rl.question("Diskon %  : ");
        waktuUtcRaw = (await rl.question("UTC ISO   : ")).trim();
      } else {
        const baris: string[] = [];
        for await (const line of rl) {
          baris.push(line.trim());
        }
        pelanggan = baris[0] ?? "";
        paket = baris[1] ?? "";
        tarifRupiahRaw = baris[2] ?? "";
        diskonPersenRaw = baris[3] ?? "";
        waktuUtcRaw = baris[4] ?? "";
      }

      input = {
        pelanggan,
        paket,
        tarifRupiahRaw,
        diskonPersenRaw: diskonPersenRaw.trim() === "" ? undefined : diskonPersenRaw,
        waktuUtcIso: waktuUtcRaw === "" ? "2026-12-10T05:00:00Z" : waktuUtcRaw,
      };
    } finally {
      rl.close();
    }
  }

  const struk = hitungStrukKasir(input);
  console.log(formatStrukTeks(struk));
}

if (import.meta.main) {
  try {
    await jalankanCli();
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  }
}
