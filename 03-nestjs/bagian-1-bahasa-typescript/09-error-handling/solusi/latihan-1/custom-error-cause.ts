export class StudioGatewayError extends Error {
  readonly kode: string;

  constructor(kode: string, pesan: string, cause?: unknown) {
    super(pesan, { cause });
    this.name = 'StudioGatewayError';
    this.kode = kode;
  }
}

export function panggilDenganPenyebab(): never {
  try {
    throw new RangeError('Timeout antrean audio');
  } catch (err) {
    throw new StudioGatewayError('GATEWAY_GAGAL', 'Sinkron jadwal studio gagal', err);
  }
}
