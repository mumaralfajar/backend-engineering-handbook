// File: solusi/latihan-4/kalkulator.mjs
// Ekspresi ditulis postfix: "harga jumlah * ongkir +" berarti harga * jumlah + ongkir.

const OPERASI = {
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '*': (a, b) => a * b,
};

// Token yang sah: operator, bilangan bulat tak negatif, atau nama variabel.
function pecah(sumber) {
  const daftar = sumber.trim().split(/\s+/);
  for (const token of daftar) {
    if (!Object.hasOwn(OPERASI, token) && !/^(\d+|[A-Za-z_]\w*)$/.test(token)) {
      throw new SyntaxError(`token tidak sah: "${token}"`);
    }
  }
  return daftar;
}

// Interpreter: membaca dan menafsirkan ulang source setiap kali dijalankan.
export function interpretasi(sumber, variabel) {
  const stack = [];
  for (const token of pecah(sumber)) {
    if (Object.hasOwn(OPERASI, token)) {
      const b = stack.pop();
      const a = stack.pop();
      if (a === undefined || b === undefined) throw new SyntaxError(`operand kurang untuk ${token}`);
      stack.push(OPERASI[token](a, b));
    } else if (/^\d+$/.test(token)) {
      stack.push(Number(token));
    } else if (Object.hasOwn(variabel, token)) {
      stack.push(variabel[token]);
    } else {
      throw new ReferenceError(`variabel tidak dikenal: ${token}`);
    }
  }
  if (stack.length !== 1) throw new SyntaxError('ekspresi tidak lengkap');
  return stack[0];
}

// Compiler mini: memeriksa source sekali, menghasilkan function siap pakai.
export function kompilasi(sumber) {
  const stack = [];
  for (const token of pecah(sumber)) {
    if (Object.hasOwn(OPERASI, token)) {
      const kanan = stack.pop();
      const kiri = stack.pop();
      if (!kiri || !kanan) throw new SyntaxError(`operand kurang untuk ${token}`);
      const operasi = OPERASI[token];
      stack.push((v) => operasi(kiri(v), kanan(v)));
    } else if (/^\d+$/.test(token)) {
      const angka = Number(token);
      stack.push(() => angka);
    } else {
      stack.push((v) => {
        if (!Object.hasOwn(v, token)) throw new ReferenceError(`variabel tidak dikenal: ${token}`);
        return v[token];
      });
    }
  }
  if (stack.length !== 1) throw new SyntaxError('ekspresi tidak lengkap');
  return stack[0];
}
