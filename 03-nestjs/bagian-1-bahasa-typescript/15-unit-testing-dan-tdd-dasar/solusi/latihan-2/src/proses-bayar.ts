import { kirimTagihanGateway } from './gateway-pembayaran.ts';

export interface KebijakanAdmin {
  biayaAdminSen(): number;
}

export function bayarPesanan(
  idOrder: string,
  nominalSen: number,
  kebijakan: KebijakanAdmin,
): { totalTagihSen: number; sukses: boolean } {
  const totalTagihSen = nominalSen + kebijakan.biayaAdminSen();
  const sukses = kirimTagihanGateway(idOrder, totalTagihSen);
  return { totalTagihSen, sukses };
}
