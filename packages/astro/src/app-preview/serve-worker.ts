/** The renderer of `serve.ts`, in a thread of its own: it takes the content once, and a new one takes over after a change. */

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { parentPort, workerData } from "node:worker_threads";

import sharp from "sharp";

import type * as Renderer from "./entry.js";
import { isText } from "./drafts.js";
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
/**
 * A page to make; the texts that changed since the start, only before the first page; the home page and
 * the lists, so that what all pages share is there when somebody opens the first one; or a picture that a renderer made before, for `picture` of this one.
 */
export type Task = { id: number; path: string } | { changed: string[] } | { warm: true } | { picture: number; bytes: Uint8Array | null };
/** `problems`: what the renderer said about the content. `ready: false`: it cannot take the change, because a template has read the file. */
export type Answer = { ready: boolean; problems: string[] } | { id: number; page: Renderer.Page } | { id: number; error: string } | { picture: number; key: string } | { made: string; bytes: Uint8Array } | { warm: true };

const { bundle, content, manifest, list, sizes } = workerData as WorkerData;
const port = parentPort!;
const tell = (answer: Answer): void => port.postMessage(answer);

/** The templates think that the project is at `/site`. They can read the content and the files of the bundle, and nothing else. */
function place(path: string): string | null {
  const inside = relative("/site", path).split(sep).join("/");
  if (inside.startsWith("..")) return null;
  return inside === manifest.root || inside.startsWith(`${manifest.root}/`) ? join(content, inside.slice(manifest.root.length)) : join(bundle, "files", inside);
}
/** What the templates have read, by its place on the disk. */
const known = new Set<string>();
const read = (path: string): Buffer | null => {
  const file = place(path);
  if (file) known.add(file);
  return file && existsSync(file) && statSync(file).isFile() ? readFileSync(file) : null;
};
const asked = new Map<number, (bytes: Uint8Array | null) => void>();
let pictures = 0;
/** The pages that somebody waits for. */
let inWork = 0;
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
    // The next renderer needs the same pictures: the server keeps them.
    const key = `${createHash("sha1").update(bytes).digest("hex")} ${JSON.stringify([width, height, fit, format, quality])}`;
    const known = await new Promise<Uint8Array | null>((done) => {
      asked.set(++pictures, done);
      tell({ picture: pictures, key });
    });
    if (known) return known;
    const picture = sharp(bytes).rotate();
    if (width || height) picture.resize({ ...(width ? { width } : {}), ...(height ? { height } : {}), fit: (fit ?? "cover") as "cover" });
    if (format) picture.toFormat(format as "webp", quality ? { quality } : {});
    const made = await picture.toBuffer();
    tell({ made: key, bytes: made });
    return made;
  },
};
process.cwd = () => "/site";

const renderer = (await import(pathToFileURL(join(bundle, "server", manifest.entry)).href)) as typeof Renderer;
const textsOf = (paths: string[]) => Object.fromEntries(paths.map((path) => [path, readFileSync(join(content, path), "utf8")]));
const problems = await renderer.open({ files: textsOf(list.filter(isText)), list, sizes, others: readFileSync(join(bundle, "others.txt"), "utf8"), tolerant: true });

port.on("message", (task: Task) => {
  if ("picture" in task) {
    asked.get(task.picture)?.(task.bytes);
    asked.delete(task.picture);
    return;
  }
  if ("warm" in task) return void warm();
  if ("changed" in task) {
    if (task.changed.some((path) => known.has(join(content, path)))) return tell({ ready: false, problems: [] });
    const before = problems.length;
    void renderer.change(textsOf(task.changed)).then(() => tell({ ready: true, problems: problems.slice(before) }));
    return;
  }
  const { id, path } = task;
  inWork++;
  renderer
    .render(path)
    .then(
      (page) => tell({ id, page }),
      (error: unknown) => tell({ id, error: error instanceof Error ? error.message : String(error) }),
    )
    .finally(() => inWork--);
});
/** Page by page: one that somebody asks for comes first. */
async function warm(): Promise<void> {
  // The set grows in the loop: the home page links to the lists of the website.
  const pages = new Set(["/", ...renderer.fixedPages().map((path) => (path.endsWith("/") ? path : `${path}/`))]);
  for (const path of pages) {
    do await new Promise((done) => setTimeout(done, 20));
    while (inWork > 0);
    const page = await renderer.render(path).catch(() => null);
    if (path === "/") for (const [, name] of page?.text.matchAll(/href="\/([\w-]+)\/?"/g) ?? []) pages.add(`/${name}/`);
  }
  tell({ warm: true });
}
tell({ ready: true, problems });
