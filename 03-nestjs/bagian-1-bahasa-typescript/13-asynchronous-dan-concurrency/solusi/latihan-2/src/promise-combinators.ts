export async function gabungLayananParalel(): Promise<{
  readonly total: number;
  readonly tercepat: string;
}> {
  const [a, b] = await Promise.all([Promise.resolve(150_000), Promise.resolve(200_000)]);
  const tercepat = await Promise.race([
    new Promise<string>((r) => setTimeout(() => r('PRIM'), 5)),
    new Promise<string>((r) => setTimeout(() => r('SEC'), 50)),
  ]);
  return { total: a + b, tercepat };
}
