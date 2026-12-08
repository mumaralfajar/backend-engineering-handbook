// File: src/draft-store.mjs
// Penyimpanan draf booking di memory. Satu object ini bisa dimiliki satu instance
// saja (stateful), atau dipakai bersama (meniru store eksternal seperti Redis).
export function createDraftStore() {
  const drafts = new Map();

  return {
    async get(draftId) {
      return [...(drafts.get(draftId) ?? [])];
    },
    // Tambah satu item dalam satu operasi, tanpa baca-ubah-tulis di sisi pemanggil.
    async append(draftId, item) {
      const items = drafts.get(draftId) ?? [];
      items.push(item);
      drafts.set(draftId, items);
      return [...items];
    },
  };
}
