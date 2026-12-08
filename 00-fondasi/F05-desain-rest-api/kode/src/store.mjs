// File: src/store.mjs
// "Database" di memory berisi data fiktif. Setiap createStore() menghasilkan salinan baru.

const PRODUCTS = [
  { id: 'prd-001', name: 'Kopi Gayo 250 g', category: 'minuman', priceIdr: 65000, stock: 40 },
  { id: 'prd-002', name: 'Teh Melati 100 g', category: 'minuman', priceIdr: 18000, stock: 120 },
  { id: 'prd-003', name: 'Gula Aren 500 g', category: 'bahan', priceIdr: 27000, stock: 75 },
  { id: 'prd-004', name: 'Sambal Bawang 150 g', category: 'bumbu', priceIdr: 32000, stock: 30 },
  { id: 'prd-005', name: 'Keripik Singkong 200 g', category: 'camilan', priceIdr: 18000, stock: 90 },
  { id: 'prd-006', name: 'Madu Hutan 300 ml', category: 'bahan', priceIdr: 95000, stock: 12 },
];

const ORDERS = ['Budi', 'Siti', 'Agus', 'Dewi', 'Rina'].map((customerName, i) => ({
  id: `ord-000${i + 1}`,
  customerName,
  items: [{ productId: PRODUCTS[i].id, quantity: 1 }],
  totalIdr: PRODUCTS[i].priceIdr,
  createdAt: `2026-01-0${i + 1}T03:00:00.000Z`,
}));

export function createStore() {
  return {
    products: structuredClone(PRODUCTS),
    orders: structuredClone(ORDERS),
  };
}
