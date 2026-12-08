// File: mongo/dasar.js
// Dijalankan dengan: mongosh --quiet /tmp/dasar.js (lihat README).
const shop = db.getSiblingDB('belajar_f07');
shop.dropDatabase(); // agar skrip bisa diulang; hanya database latihan ini

// 1. Insert: satu produk = satu document, boleh punya field berbeda.
shop.products.insertMany([
  {
    _id: 'KB-01', name: 'Keyboard', priceIdr: 250000, stock: 12,
    tags: ['elektronik', 'promo'], specs: { layout: 'TKL', switchType: 'red' },
  },
  { _id: 'MS-02', name: 'Mouse', priceIdr: 120000, stock: 40, tags: ['elektronik'] },
  { _id: 'KP-03', name: 'Kopi bubuk', priceIdr: 45000, stock: 0, expiresOn: ISODate('2027-06-30') },
]);

// 2. Query: filter, projection, sort.
print('--- produk elektronik, termahal dulu ---');
printjson(
  shop.products
    .find({ tags: 'elektronik' }, { name: 1, priceIdr: 1 })
    .sort({ priceIdr: -1 })
    .toArray(),
);

print('--- field di dalam sub-document ---');
printjson(shop.products.findOne({ 'specs.layout': 'TKL' }, { _id: 0, name: 1 }));

// 3. Update atomik pada satu document: kurangi stok hanya jika cukup.
const take = (qty) =>
  shop.products.updateOne({ _id: 'KB-01', stock: { $gte: qty } }, { $inc: { stock: -qty } });
print('ambil 10:', take(10).modifiedCount);
print('ambil 10 lagi:', take(10).modifiedCount);
print('sisa stok:', shop.products.findOne({ _id: 'KB-01' }).stock);

// 4. Index dan query plan.
const plan = () =>
  shop.products.find({ name: 'Mouse' }).explain().queryPlanner.winningPlan;
const stages = (node) => [node.stage, ...(node.inputStage ? stages(node.inputStage) : [])];
print('tanpa index:', stages(plan()).join(' <- '));
shop.products.createIndex({ name: 1 });
print('dengan index:', stages(plan()).join(' <- '));

// 5. Skema fleksibel: salah ketik nama field diterima tanpa protes.
shop.products.insertOne({ _id: 'HS-04', name: 'Headset', priceIdr: 200000, stcok: 5 });
print('produk tanpa field stock:', shop.products.countDocuments({ stock: { $exists: false } }));
shop.products.deleteOne({ _id: 'HS-04' });

// 6. Validator: aturan skema ditegakkan database.
shop.runCommand({
  collMod: 'products',
  validator: {
    $jsonSchema: {
      required: ['name', 'priceIdr', 'stock'],
      properties: {
        priceIdr: { bsonType: ['int', 'long'], minimum: 0 },
        stock: { bsonType: ['int', 'long'], minimum: 0 },
      },
    },
  },
});
try {
  shop.products.insertOne({ _id: 'HS-04', name: 'Headset', priceIdr: 200000, stcok: 5 });
} catch (error) {
  print('ditolak:', error.errmsg);
}
