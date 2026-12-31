/**
 * The content of the example website in the memory of the page: the files as they are now, and as the last publication
 * has them. A photo of the example stays on the server until somebody looks at it.
 */

import { ApiError, ConflictError, type ContentFiles, type FileChange } from "@micacms/runtime";

/** The runtime's content root. */
export const CONTENT = "/site/content";

/** The size of an image and its format, as the templates take it. */
export type Dimensions = [width: number, height: number, format: string];

/** A state of a file. It never changes: a save makes another one. */
export interface File {
  /** What it holds, or the address that has it. */
  data: Uint8Array | string;
  size: number;
  modifiedAt: string;
  /** From the bytes, as Git compares files. */
  digest: string;
  dimensions?: Dimensions;
}

/** `content.json`, which `scripts/assemble.mjs` writes. */
export interface Example {
  texts: Record<string, string>;
  /** The other files, such as the photos. */
  media: Record<string, { size: number; digest: string; dimensions?: Dimensions }>;
}

/** Enough of a file for its type and its size. */
const HEAD = 512 * 1024;
const encoder = new TextEncoder(), decoder = new TextDecoder();
/** Before the visit: the pages of the editor say when a file changed. */
const BEFORE = "2026-12-01T09:00:00.000Z";

export async function digestOf(bytes: Uint8Array): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>));
  return [...hash.subarray(0, 8)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function bytesOf({ data }: File): Promise<Uint8Array> {
  return typeof data === "string" ? new Uint8Array(await (await fetch(data)).arrayBuffer()) : data;
}

/** An image that somebody added. Null for another file. */
async function measure(bytes: Uint8Array, path: string): Promise<Dimensions | undefined> {
  const image = await createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>])).catch(() => null);
  const format = /\.(\w+)$/.exec(path)?.[1]?.toLowerCase() ?? "";
  return image ? [image.width, image.height, format === "jpg" ? "jpeg" : format] : undefined;
}

export class Memory {
  now = new Map<string, File>();
  published = new Map<string, File>();
  /** Hears the paths of each change. */
  onChange: (paths: string[]) => void = () => {};

  static async of({ texts, media }: Example): Promise<Memory> {
    const memory = new Memory();
    for (const [path, text] of Object.entries(texts)) {
      const data = encoder.encode(text);
      memory.now.set(path, { data, size: data.length, modifiedAt: BEFORE, digest: await digestOf(data) });
    }
    for (const [path, facts] of Object.entries(media)) memory.now.set(path, { data: `/content/${path}`, modifiedAt: BEFORE, ...facts });
    memory.published = new Map(memory.now);
    return memory;
  }

  /** Applies all changes or none: the new state takes the place of the old one at the end. */
  async write(changes: FileChange[]): Promise<void> {
    const next = new Map(this.now);
    const paths: string[] = [];
    for (const change of changes) {
      if (change.type === "write") {
        const data = typeof change.contents === "string" ? encoder.encode(change.contents) : change.contents;
        next.set(change.path, await this.fileOf(data, change.path));
        paths.push(change.path);
      } else if (change.type === "copy") {
        const from = next.get(change.from);
        if (!from) throw new Error(`There is no file ${change.from}.`);
        next.set(change.path, { ...from, dimensions: from.dimensions ?? (await measure(await bytesOf(from), change.path)), modifiedAt: new Date().toISOString() });
        paths.push(change.path);
      } else {
        for (const path of [...next.keys()]) {
          if (path !== change.path && !(change.type === "deleteTree" && path.startsWith(`${change.path}/`))) continue;
          next.delete(path);
          paths.push(path);
        }
      }
    }
    this.now = next;
    this.onChange(paths);
  }

  async fileOf(data: Uint8Array, path: string): Promise<File> {
    return { data, size: data.length, modifiedAt: new Date().toISOString(), digest: await digestOf(data), ...(isText(path) ? {} : { dimensions: await measure(data, path) }) };
  }

  /** Puts files back as the last publication has them. */
  restore(paths: string[]): void {
    const next = new Map(this.now);
    for (const path of paths) {
      const before = this.published.get(path);
      if (before) next.set(path, before);
      else next.delete(path);
    }
    this.now = next;
    this.onChange(paths);
  }

  publish(paths: string[]): void {
    for (const path of paths) {
      const file = this.now.get(path);
      if (file) this.published.set(path, file);
      else this.published.delete(path);
    }
  }

  /** What `git status` would say. */
  changes(): Array<{ path: string; kind: "new" | "changed" | "gone" }> {
    const kindOf = (path: string): "new" | "changed" | "gone" | null => {
      const [now, before] = [this.now.get(path), this.published.get(path)];
      if (!before) return "new";
      if (!now) return "gone";
      return now.digest === before.digest ? null : "changed";
    };
    return [...new Set([...this.now.keys(), ...this.published.keys()])].sort().flatMap((path) => {
      const kind = kindOf(path);
      return kind ? [{ path, kind }] : [];
    });
  }
}

export const isText = (path: string): boolean => /\.(json|mdoc)$/.test(path);
export const textOf = (file: File | undefined): string | null => (file && typeof file.data !== "string" ? decoder.decode(file.data) : null);

/** The names in a folder, the files and the folders in it. */
export function listOf(files: ReadonlyMap<string, File>, folder: string): Array<{ name: string; type: "file" | "directory" }> {
  const start = folder === "" ? "" : `${folder}/`;
  const names = new Map<string, "file" | "directory">();
  for (const path of files.keys()) {
    if (!path.startsWith(start)) continue;
    const [name, ...deeper] = path.slice(start.length).split("/");
    names.set(name!, deeper.length > 0 ? "directory" : "file");
  }
  return [...names].map(([name, type]) => ({ name, type })).sort((a, b) => a.name.localeCompare(b.name));
}

/** The files as the runtime reads and saves them. */
export function memoryFiles(memory: Memory): ContentFiles {
  const files: ContentFiles = {
    origin: "The example website, in the memory of this page",
    read: async (path) => textOf(memory.now.get(path)),
    list: async (path) => listOf(memory.now, path),
    async readHead(path, length) {
      const file = memory.now.get(path);
      return file ? (await bytesOf(file)).slice(0, length) : null;
    },
    async readStream(path) {
      const file = memory.now.get(path);
      return file ? new Blob([(await bytesOf(file)) as Uint8Array<ArrayBuffer>]).stream() : null;
    },
    async receive(path, body, limit) {
      const data = new Uint8Array(await new Response(body as ReadableStream<Uint8Array<ArrayBuffer>>).arrayBuffer());
      if (data.length > limit) throw new ApiError("payload_too_large", "The file is too large for the demo.");
      // Not a change that somebody sees: the runtime copies it to its place.
      memory.now.set(path, { data, size: data.length, modifiedAt: new Date().toISOString(), digest: await digestOf(data) });
      return { size: data.length, head: data.slice(0, HEAD) };
    },
    async stat(path) {
      const file = memory.now.get(path);
      return file ? { size: file.size, modifiedAt: file.modifiedAt } : null;
    },
    revision: async (path) => memory.now.get(path)?.digest ?? null,
    async apply(input, after) {
      const stale = Object.entries(input.expect ?? {}).flatMap(([path, wanted]) => ((memory.now.get(path)?.digest ?? null) === wanted ? [] : [path]));
      if (stale.length > 0) throw new ConflictError("These files changed since they were read.", stale);
      await memory.write(input.changes);
      return (await after?.(files)) as never;
    },
  };
  return files;
}
