/** The renderer of `serve.ts`, in a thread of its own: it takes the content once, and a new one takes over after a change. */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { parentPort, workerData } from "node:worker_threads";

import sharp from "sharp";

import type * as Renderer from "./entry.js";
import type { Manifest } from "./finish.js";
import type { PictureChange } from "./host.js";

export interface WorkerData {
  /** The folder of the bundle. */
  bundle: string;
  /** The content root, with the drafts. */
  content: string;
  manifest: Manifest;
  /** The paths of all files of the content. */
  list: string[];
  sizes: Renderer.Content["sizes"];
}
/** `problems`: what the renderer said about the content. */
export type Answer = { ready: true; problems: string[] } | { id: number; page: Renderer.Page } | { id: number; error: string };

const { bundle, content, manifest, list, sizes } = workerData as WorkerData;
const port = parentPort!;

/** The templates think that the project is at `/site`. They can read the content and the files of the bundle, and nothing else. */
function place(path: string): string | null {
  const inside = relative("/site", path).split(sep).join("/");
  if (inside.startsWith("..")) return null;
  return inside === manifest.root || inside.startsWith(`${manifest.root}/`) ? join(content, inside.slice(manifest.root.length)) : join(bundle, "files", inside);
}
const read = (path: string): Buffer | null => {
  const file = place(path);
  return file && existsSync(file) && statSync(file).isFile() ? readFileSync(file) : null;
};
globalThis.micaHost = {
  exists: (path) => existsSync(place(path) ?? ""),
  read,
  list: (path) => {
    const folder = place(path);
    return folder && existsSync(folder) ? readdirSync(folder) : [];
  },
  picture: async (source, { width, height, fit, format, quality }: PictureChange) => {
    const bytes = typeof source === "string" ? read(source) : source;
    if (!bytes) return null;
    const picture = sharp(bytes).rotate();
    if (width || height) picture.resize({ ...(width ? { width } : {}), ...(height ? { height } : {}), fit: (fit ?? "cover") as "cover" });
    if (format) picture.toFormat(format as "webp", quality ? { quality } : {});
    return picture.toBuffer();
  },
};
process.cwd = () => "/site";

const renderer = (await import(pathToFileURL(join(bundle, "server", manifest.entry)).href)) as typeof Renderer;
const texts = list.filter((path) => /\.(json|mdoc)$/.test(path)).map((path) => [path, readFileSync(join(content, path), "utf8")] as const);
const problems = await renderer.open({ files: Object.fromEntries(texts), list, sizes, others: readFileSync(join(bundle, "others.txt"), "utf8"), tolerant: true });

const tell = (answer: Answer): void => port.postMessage(answer);
port.on("message", ({ id, path }: { id: number; path: string }) => {
  renderer.render(path).then(
    (page) => tell({ id, page }),
    (error: unknown) => tell({ id, error: error instanceof Error ? error.message : String(error) }),
  );
});
tell({ ready: true, problems });
