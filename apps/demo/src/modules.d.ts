/** `packages/astro/src/app-preview/node-crypto.ts`: see `vite.config.ts`. */
declare module "mica:own-hash" {
  export function createHash(name: string): { update(data: string | Uint8Array): ReturnType<typeof createHash>; digest(kind: "hex"): string };
}

/** The version of the runtime in this demo: see `vite.config.ts`. */
declare const MICA_VERSION: string;
