export interface AuthStrategi {
  verifikasi(token: string): boolean;
}

export class BearerAuth implements AuthStrategi {
  verifikasi(token: string): boolean {
    return token.startsWith('BEARER-');
  }
}

export class EventDispatcher {
  readonly #listeners: ((event: string) => void)[] = [];

  tambah(fn: (event: string) => void): void {
    this.#listeners.push(fn);
  }

  kirim(event: string): void {
    for (const fn of this.#listeners) {
      fn(event);
    }
  }
}
