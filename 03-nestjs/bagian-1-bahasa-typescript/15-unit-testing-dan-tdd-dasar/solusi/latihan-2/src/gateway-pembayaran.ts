export function kirimTagihanGateway(idOrder: string, nominalSen: number): boolean {
  return Boolean(idOrder) && nominalSen > 0;
}
