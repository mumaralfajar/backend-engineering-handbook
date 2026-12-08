export function rekamUrutanLoopAsync(): Promise<readonly string[]> {
  return new Promise((resolve) => {
    const out: string[] = [];
    setTimeout(() => {
      out.push('MACRO');
      resolve(out);
    }, 0);
    queueMicrotask(() => out.push('MICRO'));
    out.push('SYNC');
  });
}
