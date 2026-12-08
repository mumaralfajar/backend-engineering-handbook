function labelVersi<T extends new (...args: any[]) => object>(
  target: T,
  _ctx: ClassDecoratorContext<T>,
) {
  return class extends target {
    readonly versiApi = 'v2';
  };
}

@labelVersi
export class KatalogServiceSimulasi {
  readonly nama = 'KatalogMelati';
}

const svc = new KatalogServiceSimulasi() as KatalogServiceSimulasi & { readonly versiApi: string };
console.log(`DECORATOR_OK=${svc.nama}:${svc.versiApi}`);
