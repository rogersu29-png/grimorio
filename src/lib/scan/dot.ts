// Compara una huella con todas las del índice. Es lo que más veces se hace: escrito en JavaScript tardaba diez veces más.
/** «dot.wat» ya compilado. */
const CODE = "AGFzbQEAAAABCAFgBH9/f38AAwIBAAUDAQABBxACBm1lbW9yeQIAA2RvdAAACuMDAeADAQJ7AkADQCACRQ0B/QwAAAAAAAAAAAAAAAAAAAAAIQUgAf0AAAAhBCAFIAT9hwEgAP0ABAD9ugEgBP2IASAA/QAEEP26Af2uAf2uASEFIAH9AAAQIQQgBSAE/YcBIAD9AAQg/boBIAT9iAEgAP0ABDD9ugH9rgH9rgEhBSAB/QAAICEEIAUgBP2HASAA/QAEQP26ASAE/YgBIAD9AARQ/boB/a4B/a4BIQUgAf0AADAhBCAFIAT9hwEgAP0ABGD9ugEgBP2IASAA/QAEcP26Af2uAf2uASEFIAH9AABAIQQgBSAE/YcBIAD9AASAAf26ASAE/YgBIAD9AASQAf26Af2uAf2uASEFIAH9AABQIQQgBSAE/YcBIAD9AASgAf26ASAE/YgBIAD9AASwAf26Af2uAf2uASEFIAH9AABgIQQgBSAE/YcBIAD9AATAAf26ASAE/YgBIAD9AATQAf26Af2uAf2uASEFIAH9AABwIQQgBSAE/YcBIAD9AATgAf26ASAE/YgBIAD9AATwAf26Af2uAf2uASEFIAUgBSAF/Q0ICQoLDA0ODwABAgMEBQYH/a4BIQUgAyAF/RsAIAX9GwFqNgIAIAFBgAFqIQEgA0EEaiEDIAJBAWshAgwACwsL";
export const DIM = 128;

/** Guarda las huellas de todas las cartas y da el parecido de una con cada una. */
export class Prints {
  private memory: WebAssembly.Memory; private dot: (query: number, rows: number, n: number, out: number) => void;
  private query: Int16Array; private out: Int32Array; private norm: Float32Array; private used = 0;
  /** Parecido de la última huella con cada fila, de -1 a 1. */ readonly sims: Float32Array;
  constructor(private size: number) {
    const { memory, dot } = new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(CODE), (c) => c.charCodeAt(0)))).exports;
    this.memory = memory as WebAssembly.Memory; this.dot = dot as Prints["dot"];
    // Delante, la huella que se busca; luego todas las filas, y al final, los resultados.
    this.memory.grow(Math.ceil((2 * DIM + size * (DIM + 4)) / 65536));
    this.query = new Int16Array(this.memory.buffer, 0, DIM); this.out = new Int32Array(this.memory.buffer, 2 * DIM + size * DIM, size);
    this.norm = new Float32Array(size); this.sims = new Float32Array(size);
  }
  /** Añade filas. */
  add(rows: Int8Array) {
    const n = rows.length / DIM;
    new Int8Array(this.memory.buffer, 2 * DIM + this.used * DIM, rows.length).set(rows);
    for (let i = 0, p = 0; i < n; i++) { let s = 0; for (let d = 0; d < DIM; d++, p++) s += rows[p] * rows[p]; this.norm[this.used + i] = 1 / Math.sqrt(s || 1); }
    this.used += n;
  }
  /** «v», de longitud 1. */
  compare(v: Float32Array): Float32Array {
    let top = 1e-9;
    for (const a of v) top = Math.max(top, Math.abs(a));
    const k = 32767 / top;
    for (let d = 0; d < DIM; d++) this.query[d] = Math.round(v[d] * k);
    this.dot(0, 2 * DIM, this.used, this.out.byteOffset);
    for (let i = 0; i < this.size; i++) this.sims[i] = (this.out[i] * this.norm[i]) / k;
    return this.sims;
  }
}
