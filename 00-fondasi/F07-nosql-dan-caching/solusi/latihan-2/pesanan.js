// File: pesanan.js
const shop = db.getSiblingDB('belajar_f07_latihan2');
shop.dropDatabase();

// Item di-embed karena selalu dibaca bersama pesanannya dan jumlahnya terbatas.
// name dan unitPriceIdr sengaja disalin: pesanan merekam harga saat transaksi.
const order = (id, customer, items) => ({ _id: id, customer, items });
const item = (sku, name, unitPriceIdr, qty) => ({ sku, name, unitPriceIdr, qty });

shop.orders.insertMany([
  order('SO-001', 'Ani', [item('KB-01', 'Keyboard', 250000, 1), item('MS-02', 'Mouse', 120000, 2)]),
  order('SO-002', 'Budi', [item('MS-02', 'Mouse', 120000, 1)]),
  order('SO-003', 'Ani', [item('KB-01', 'Keyboard', 250000, 2)]),
]);

print('--- pesanan yang berisi MS-02 ---');
printjson(shop.orders.find({ 'items.sku': 'MS-02' }, { _id: 1 }).sort({ _id: 1 }).toArray());

print('--- total belanja per pelanggan ---');
printjson(
  shop.orders
    .aggregate([
      { $unwind: '$items' },
      {
        $group: {
          _id: '$customer',
          totalIdr: { $sum: { $multiply: ['$items.unitPriceIdr', '$items.qty'] } },
        },
      },
      { $sort: { totalIdr: -1 } },
    ])
    .toArray(),
);

const stages = (node) => [node.stage, ...(node.inputStage ? stages(node.inputStage) : [])];
const plan = () => shop.orders.find({ customer: 'Ani' }).explain().queryPlanner.winningPlan;
print('tanpa index:', stages(plan()).join(' <- '));
shop.orders.createIndex({ customer: 1 });
print('dengan index:', stages(plan()).join(' <- '));
