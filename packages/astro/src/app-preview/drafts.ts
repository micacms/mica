/** The content of Mica's clone for `serve.ts`: its files, the sizes of its images, and what changed since a version. */

import { readdir, stat } from "node:fs/promises";
import { join, normalize, relative, sep } from "node:path";

import type { Changes } from "./follow.js";
import { isImage, sizeOf, type ImageSize, type Sharp } from "./sizes.js";

/** A file that Mica writes before it gets its real name. */
const TEMPORARY = /\.mica-\d+-\d+(?:$|\/)/;
/** So many changes keep their files: a page that is older loads again. */
const KEPT = 50;

export class Drafts {
  /** What each file was at the last look: a save changes the time or the size. */
  #files = new Map<string, string>();
  #sizes = new Map<string, ImageSize | null>();
  #history: Array<{ version: string; changed: string[] }> = [];
  /** A new process has other versions, so a page of the last one loads again. */
  readonly #start = Date.now().toString(36);
  #count = 0;

  constructor(
    readonly root: string,
    readonly sharp: Sharp,
  ) {}

  get version(): string {
    return `${this.#start}-${this.#count}`;
  }
  get list(): string[] {
    return [...this.#files.keys()];
  }
  get sizes(): Record<string, ImageSize> {
    return Object.fromEntries([...this.#sizes].flatMap(([path, size]) => (size ? [[path, size]] : [])));
  }

  /** Looks at the files again. True when there is something new, which is then a version of its own. */
  async look(): Promise<boolean> {
    const now = new Map<string, string>();
    const paths = (await readdir(this.root, { recursive: true, withFileTypes: true }))
      .filter((one) => !one.isDirectory())
      .map((one) => relative(this.root, join(one.parentPath, one.name)).split(sep).join("/"))
      .filter((path) => !TEMPORARY.test(path))
      .sort();
    await each(paths, async (path) => {
      // A file can go between the two looks.
      const facts = await stat(join(this.root, path)).catch(() => null);
      if (facts?.isFile()) now.set(path, `${facts.mtimeMs} ${facts.size}`);
    });
    const changed = [...new Set([...now.keys(), ...this.#files.keys()])].filter((path) => now.get(path) !== this.#files.get(path));
    if (changed.length === 0) return false;
    await each(changed.filter(isImage), async (path) => {
      if (now.has(path)) this.#sizes.set(path, await sizeOf(this.sharp, join(this.root, path)));
      else this.#sizes.delete(path);
    });
    // In the order of the paths, and not of the answers.
    this.#files = new Map(paths.flatMap((path) => (now.has(path) ? [[path, now.get(path)!]] : [])));
    this.#count++;
    this.#history = [...this.#history, { version: this.version, changed }].slice(-KEPT);
    return true;
  }

  /** The files that changed after a version, or null when that is too long ago. */
  changedSince(version: string): Changes["changed"] {
    const at = this.#history.findIndex((one) => one.version === version);
    return at < 0 ? null : [...new Set(this.#history.slice(at + 1).flatMap(({ changed }) => changed))];
  }
}

/** The path of a request without a way out of its folder, or null. Files with a dot in front are none of its business. */
export function inside(path: string): string | null {
  const clean = normalize(path.replaceAll("\\", "/"));
  return clean.includes("\0") || clean.split("/").some((part) => part.startsWith(".")) ? null : clean;
}

async function each<T>(all: T[], work: (one: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: 16 }, async () => {
      while (next < all.length) await work(all[next++]!);
    }),
  );
}
