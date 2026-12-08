import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buatKalkulatorDiskon, buatStudioAdapter } from "../src/closure-dan-this.ts";

describe("Latihan 3 · Closure lexical scope & binding 'this'", () => {
  it("closure menjaga state urutan terpisah tiap tenant", () => {
    const melati = buatKalkulatorDiskon("MLT", 10);
    const senja = buatKalkulatorDiskon("SNJ", 20);
    assert.deepEqual(melati(10_000_000), { tiket: "MLT-1", bayarSen: 9_000_000 });
    assert.deepEqual(melati(10_000_000), { tiket: "MLT-2", bayarSen: 9_000_000 });
    assert.deepEqual(senja(10_000_000), { tiket: "SNJ-1", bayarSen: 8_000_000 });
  });

  it("arrow function mempertahankan konteks sementara method biasa lepas kehilangan 'this'", () => {
    const studio = buatStudioAdapter("studio-senja-rekaan");
    assert.equal(studio.renderMethodBiasa(), "Biasa:studio-senja-rekaan");
    const lepasArrow = studio.renderArrow;
    assert.equal(lepasArrow(), "Arrow:studio-senja-rekaan");

    const lepasBiasa = studio.renderMethodBiasa as unknown as () => string;
    assert.throws(() => lepasBiasa(), TypeError);
  });
});
