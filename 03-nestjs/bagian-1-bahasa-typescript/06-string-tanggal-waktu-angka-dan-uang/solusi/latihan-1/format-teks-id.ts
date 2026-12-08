export function formatLabelDanRupiah(namaRaw: string, nomor: number, rupiah: number): {
  readonly kode: string;
  readonly panjangGrafem: number;
  readonly tampilId: string;
} {
  const kode = `${namaRaw.trim().toUpperCase()}-${String(nomor).padStart(4, '0')}`;
  const seg = new Intl.Segmenter('id-ID', { granularity: 'grapheme' });
  const panjangGrafem = [...seg.segment(namaRaw.trim())].length;
  const tampilId = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(rupiah);
  return { kode, panjangGrafem, tampilId };
}
