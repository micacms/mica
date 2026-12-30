/** Pictures in memory: the one that nobody used for the longest time goes first. */

import type { Pictures } from "./renderer.js";

export function pictureCache(limit: number): Pictures {
  const all = new Map<string, Buffer>();
  let size = 0;
  return {
    get(key) {
      const one = all.get(key);
      if (!one) return null;
      all.delete(key);
      all.set(key, one);
      return one;
    },
    set(key, bytes) {
      size += bytes.length - (all.get(key)?.length ?? 0);
      all.delete(key);
      all.set(key, bytes);
      for (const [name, one] of all) {
        if (size <= limit) break;
        all.delete(name);
        size -= one.length;
      }
    },
  };
}
