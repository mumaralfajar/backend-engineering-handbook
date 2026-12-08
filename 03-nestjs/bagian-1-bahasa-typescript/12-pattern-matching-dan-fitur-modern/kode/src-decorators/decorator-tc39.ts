// File: src-decorators/decorator-tc39.ts
// Standar Decorator ECMAScript (TC39 Stage 3) di TypeScript 5+/7 tanpa experimentalDecorators
function tandaiRuteLayanan<T extends new (...args: any[]) => object>(
  target: T,
  context: ClassDecoratorContext<T>,
) {
  const namaKelas = String(context.name);
  return class extends target {
    readonly ruteTerdaftar = `/api/${namaKelas.toLowerCase()}`;
  };
}

@tandaiRuteLayanan
class BookingControllerSimulasi {
  readonly layanan = 'salon-melati-rekaan';
}

const instance = new BookingControllerSimulasi() as BookingControllerSimulasi & {
  readonly ruteTerdaftar: string;
};
console.log(`TC39Decorator: kelas=${instance.layanan} | rute=${instance.ruteTerdaftar}`);
