// File: mongo/lost-update.js
const shop = db.getSiblingDB('belajar_f07');
shop.stocks.drop();

// SALAH: baca, hitung di aplikasi, tulis. Dua pembeli membaca angka yang sama.
shop.stocks.insertOne({ _id: 'KB-01', stock: 10 });
const readByAni = shop.stocks.findOne({ _id: 'KB-01' }).stock;
const readByBudi = shop.stocks.findOne({ _id: 'KB-01' }).stock;
shop.stocks.updateOne({ _id: 'KB-01' }, { $set: { stock: readByAni - 3 } });
shop.stocks.updateOne({ _id: 'KB-01' }, { $set: { stock: readByBudi - 4 } });
print('salah, sisa stok:', shop.stocks.findOne({ _id: 'KB-01' }).stock);

// BENAR: syarat dan pengurangan dikirim sebagai satu operasi.
shop.stocks.updateOne({ _id: 'KB-01' }, { $set: { stock: 10 } });
shop.stocks.updateOne({ _id: 'KB-01', stock: { $gte: 3 } }, { $inc: { stock: -3 } });
shop.stocks.updateOne({ _id: 'KB-01', stock: { $gte: 4 } }, { $inc: { stock: -4 } });
print('benar, sisa stok:', shop.stocks.findOne({ _id: 'KB-01' }).stock);
