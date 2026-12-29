/**
 * The last step of the bundle: it runs the templates once as the app does, one page of each route. So it finds the
 * other files that they read, says what does not work, and writes what the app must know.
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";

import type * as Renderer from "./entry.js";

/** The form of the bundle. The app takes the ones that it knows. */
const FORMAT = 1;

export interface Facts {
  out: string;
  project: string;
  /** Astro's content store of this build. */
  store: string;
  /** The folder of the website's Astro. */
  astro: string;
  site: string;
  hosts: string[];
}

export interface Manifest {
  format: number;
  /** The file in `server/` that starts the renderer. */
  entry: string;
  /** The content root, from the project. */
  root: string;
  site: string;
  hosts: string[];
  /** The hash of the model that the templates were made for. */
  model: string;
  /** The commit of the templates, when Git knows it. */
  commit: string | null;
  built: string;
  astro: string;
  /** The addresses that do not work in the app, one for each route. */
  problems: string[];
}

const { out, project, store, astro, site, hosts } = JSON.parse(process.argv[2]!) as Facts;
const need = createRequire(join(astro, "package.json"));
const say = (text: string): void => console.log(`[app-preview] ${text}`);
const isFile = (path: string): boolean => existsSync(path) && statSync(path).isFile();

/** The renderer thinks that the project is at `/site`. */
const reads = new Set<string>();
function place(path: string): string {
  const inside = relative("/site", path);
  reads.add(inside);
  return join(project, inside);
}
globalThis.micaHost = {
  exists: (path) => existsSync(place(path)),
  read: (path) => (isFile(place(path)) ? readFileSync(place(path)) : null),
  list: (path) => (existsSync(place(path)) ? readdirSync(place(path)) : []),
  picture: (source) => (typeof source === "string" ? readFileSync(place(source)) : source),
};
process.cwd = () => "/site";

const entry = readdirSync(join(out, "server")).find((name) => name.startsWith("prerender-entry"));
if (!entry) throw new Error("Astro made no file prerender-entry in the bundle.");
const renderer = (await import(pathToFileURL(join(out, "server", entry)).href)) as typeof Renderer;
const root = join(project, renderer.root);
const list = readdirSync(root, { recursive: true, withFileTypes: true })
  .filter((one) => !one.isDirectory())
  .map((one) => relative(root, join(one.parentPath, one.name)));

const others = collectionsOfOthers();
const sizes = await sizesOf(list.filter((path) => /\.(jpe?g|png|webp|avif|gif|svg|tiff?)$/i.test(path)).sort());
writeFileSync(join(out, "others.txt"), others);
writeFileSync(join(out, "sizes.json"), JSON.stringify(sizes));

const texts = list.filter((path) => /\.(json|mdoc)$/.test(path)).map((path) => [path, readFileSync(join(root, path), "utf8")] as const);
for (const text of await renderer.open({ files: Object.fromEntries(texts), list, sizes, others })) say(text);

const problems: string[] = [];
const paths = await renderer.paths(false);
for (const path of paths) {
  const problem = await renderer.render(path).then(({ status }) => (status === 200 || path.startsWith("/404") ? null : `status ${status}`), String);
  if (problem) problems.push(`${path}: ${problem}`);
}
say(`${paths.length - problems.length} of ${paths.length} routes work in the app.`);
for (const problem of problems) say(`Not in the app: ${problem}`);

const files = [...reads].filter((path) => !path.startsWith("..") && !path.startsWith(`${renderer.root}/`) && isFile(join(project, path)));
for (const path of files) {
  mkdirSync(join(out, "files", dirname(path)), { recursive: true });
  cpSync(join(project, path), join(out, "files", path), { dereference: true });
}
if (files.length > 0) say(`Other files that the templates read: ${files.join(", ")}`);

const manifest: Manifest = {
  format: FORMAT,
  entry,
  root: renderer.root,
  site,
  hosts,
  model: createHash("sha256").update(readFileSync(join(root, ".mica/schema.json"))).digest("hex"),
  commit: commit(),
  built: new Date().toISOString(),
  astro: (need("./package.json") as { version: string }).version,
  problems,
};
writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 2));

function commit(): string | null {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: project, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

/** The collections that Mica does not edit, as Astro read them for this build. */
function collectionsOfOthers(): string {
  const devalue = need("devalue") as typeof import("devalue");
  const all = devalue.parse(readFileSync(store, "utf8")) as Map<string, unknown>;
  return devalue.stringify(new Map([...all].filter(([name]) => !(name in renderer.models) && !name.startsWith("meta:"))));
}

/** Width, height and format of each image of the content. The app can have only the pointer of one in Git LFS. */
async function sizesOf(names: string[]): Promise<Renderer.Content["sizes"]> {
  const sharp = need("sharp") as (file: string) => { metadata(): Promise<{ width?: number; height?: number; format?: string; orientation?: number }> };
  const found: Record<string, [number, number, string]> = {};
  let next = 0;
  const work = async (): Promise<void> => {
    for (let name = names[next++]; name !== undefined; name = names[next++]) {
      try {
        const { width, height, format, orientation = 1 } = await sharp(join(root, name)).metadata();
        // As Astro counts them: a photo from a phone can lie on its side.
        if (width && height && format) found[name] = orientation > 4 ? [height, width, format] : [width, height, format];
      } catch {
        // Not an image, or the pointer of one: the app reads the file itself.
      }
    }
  };
  await Promise.all(Array.from({ length: 16 }, work));
  return Object.fromEntries(Object.entries(found).sort(([a], [b]) => (a < b ? -1 : 1)));
}
