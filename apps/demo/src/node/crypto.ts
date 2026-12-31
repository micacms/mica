/** `node:crypto` for the runtime: the hashes from the preview's own stand-in, and random bytes from the browser. */

export { createHash } from "mica:own-hash";

export function randomBytes(length: number): { toString(kind: string): string } {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return { toString: () => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "") };
}
