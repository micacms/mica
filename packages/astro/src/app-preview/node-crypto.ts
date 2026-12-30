/** `node:crypto` for the templates: only the hashes that name a file. The one of a web view is not immediate. */

const text = new TextEncoder();
const rotate = (value: number, by: number): number => (value >>> by) | (value << (32 - by));

/** The message in blocks of 16 words, with its end and its length. */
function words(bytes: Uint8Array): Uint32Array {
  const all = new Uint32Array((((bytes.length + 8) >> 6) + 1) * 16);
  bytes.forEach((byte, at) => (all[at >> 2]! |= byte << (24 - (at & 3) * 8)));
  all[bytes.length >> 2]! |= 0x80 << (24 - (bytes.length & 3) * 8);
  all[all.length - 1] = bytes.length * 8;
  all[all.length - 2] = Math.floor(bytes.length / 0x20000000);
  return all;
}

function sha1(bytes: Uint8Array): number[] {
  const all = words(bytes);
  const state = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  const w = new Uint32Array(80);
  for (let at = 0; at < all.length; at += 16) {
    for (let i = 0; i < 80; i++) w[i] = i < 16 ? all[at + i]! : rotate(w[i - 3]! ^ w[i - 8]! ^ w[i - 14]! ^ w[i - 16]!, 31);
    let [a, b, c, d, e] = state as [number, number, number, number, number];
    for (let i = 0; i < 80; i++) {
      const [f, k] =
        i < 20 ? [(b & c) | (~b & d), 0x5a827999] : i < 40 ? [b ^ c ^ d, 0x6ed9eba1] : i < 60 ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc] : [b ^ c ^ d, 0xca62c1d6];
      const next = (rotate(a, 27) + f + e + k + w[i]!) | 0;
      [e, d, c, b, a] = [d, c, rotate(b, 2), a, next];
    }
    [a, b, c, d, e].forEach((value, i) => (state[i] = (state[i]! + value) >>> 0));
  }
  return state;
}

/** The first bits of the roots of the first primes, which SHA-256 uses. */
const primes: number[] = [];
for (let next = 2; primes.length < 64; next++) if (primes.every((prime) => next % prime !== 0)) primes.push(next);
const bits = (value: number): number => ((value - Math.floor(value)) * 0x100000000) >>> 0;

function sha256(bytes: Uint8Array): number[] {
  const all = words(bytes);
  const state = primes.slice(0, 8).map((prime) => bits(Math.sqrt(prime)));
  const k = primes.map((prime) => bits(Math.cbrt(prime)));
  const w = new Uint32Array(64);
  for (let at = 0; at < all.length; at += 16) {
    for (let i = 0; i < 64; i++) {
      const [x, y] = [w[i - 15] ?? 0, w[i - 2] ?? 0];
      w[i] =
        i < 16 ? all[at + i]! : w[i - 16]! + (rotate(x, 7) ^ rotate(x, 18) ^ (x >>> 3)) + w[i - 7]! + (rotate(y, 17) ^ rotate(y, 19) ^ (y >>> 10));
    }
    let [a, b, c, d, e, f, g, h] = state as [number, number, number, number, number, number, number, number];
    for (let i = 0; i < 64; i++) {
      const one = (h + (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25)) + ((e & f) ^ (~e & g)) + k[i]! + w[i]!) | 0;
      const two = ((rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      [h, g, f, e, d, c, b, a] = [g, f, e, (d + one) | 0, c, b, a, (one + two) | 0];
    }
    [a, b, c, d, e, f, g, h].forEach((value, i) => (state[i] = (state[i]! + value) >>> 0));
  }
  return state;
}

/** For a phone. */
export function ownHash(name: string) {
  const make = { sha1, sha256 }[name.replace("-", "").toLowerCase()];
  if (!make) throw new Error(`The preview has no hash ${name}.`);
  const parts: Uint8Array[] = [];
  const me = {
    update(data: string | Uint8Array) {
      parts.push(typeof data === "string" ? text.encode(data) : data);
      return me;
    },
    digest(kind?: string): string {
      const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
      parts.reduce((at, part) => (all.set(part, at), at + part.length), 0);
      const hex = make(all).map((word) => word.toString(16).padStart(8, "0")).join("");
      if (kind === "hex") return hex;
      const raw = btoa(hex.replace(/../g, (pair) => String.fromCharCode(parseInt(pair, 16))));
      return kind === "base64url" ? raw.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : raw;
    },
  };
  return me;
}
/** Node's own module, on a host with Node. A phone has only the hashes above. */
const real = globalThis.process?.getBuiltinModule?.("node:crypto");
const no = (name: string) => (): never => {
  throw new Error(`The preview cannot use node:crypto (${name}).`);
};
export const createHash = real?.createHash ?? ownHash;
export const randomUUID = (): string => crypto.randomUUID();
export const randomBytes = real?.randomBytes ?? no("randomBytes"), createHmac = real?.createHmac ?? no("createHmac"), timingSafeEqual = real?.timingSafeEqual ?? no("timingSafeEqual");
export const createCipheriv = real?.createCipheriv ?? no("createCipheriv"), createDecipheriv = real?.createDecipheriv ?? no("createDecipheriv");
export default real ?? { createHash, randomUUID };
