export function cekStatusStudioWib(sekarangUtc: () => Temporal.Instant): {
  readonly waktuWib: string;
  readonly waktuWit: string;
  readonly masihJamKerja: boolean;
} {
  const inst = sekarangUtc();
  const wib = inst.toZonedDateTimeISO('Asia/Jakarta');
  const wit = inst.toZonedDateTimeISO('Asia/Jayapura');
  return {
    waktuWib: wib.toString(),
    waktuWit: wit.toString(),
    masihJamKerja: wib.hour >= 9 && wib.hour < 18,
  };
}
