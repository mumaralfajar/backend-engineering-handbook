// File: packages/app/src/legacy-pajak.cjs
// Contoh modul CommonJS lama yang tetap bisa dimuat dari proyek ESM via createRequire
module.exports = {
  hitungPajakLayananSen(subtotalSen, tarifPersen) {
    return Math.round((subtotalSen * tarifPersen) / 100);
  },
};
