/**
 * The last step of the bundle: it runs the templates once as a host does, one page of each route. So it finds the
 * other files that they read, says what does not work, and writes what the host must know.
 */

import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, posix, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";

import { FORMAT, type Content, type Manifest, type Renderer } from "./contract.js";
import type * as Entry from "./entry.js";
import { closedHosts } from "./hosts.js";
import { say } from "./say.js";
import { withoutFolder } from "./site.js";
import { isImage, sizeOf, type Sharp } from "./sizes.js";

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

const { out, project, store, astro, site, hosts } = JSON.parse(process.argv[2]!) as Facts;
const need = createRequire(join(astro, "package.json"));
const isFile = (path: string): boolean => existsSync(path) && statSync(path).isFile();

/** The renderer thinks that the project is at `/site`. */
const reads = new Set<string>();
/** How often a template asked for a file that is not content. */
let asked = 0;
/** Files that a template asks for and that must not leave this computer. For the template, they are not there, as on the host. */
const kept = new Map<string, boolean>();
/** Files that a template asks for beside the project, such as another package of the repository. The host has none of them. */
const outside = new Set<string>();
function isKept(inside: string): boolean {
  if (inside.startsWith("node_modules/")) return false;
  const before = kept.get(inside);
  if (before !== undefined) return before;
  // Git ignores what has a secret, such as `.env`. Outside a repository, Git knows nothing.
  const is = /(^|\/)\.env/.test(inside) || spawnSync("git", ["check-ignore", "--quiet", "--", inside], { cwd: project, stdio: "ignore" }).status === 0;
  kept.set(inside, is);
  return is;
}
function place(path: string): string {
  const inside = posix.relative("/site", path);
  const file = join(project, inside);
  if (inside.startsWith("..")) {
    if (existsSync(file)) outside.add(inside);
    return "";
  }
  if (!isFile(file) || inContent(inside)) return file;
  asked++;
  if (isKept(inside)) return "";
  reads.add(inside);
  return file;
}
/** The names in a folder, as the host has them: all files below go into the bundle, without the ones that Git ignores. */
function listOf(path: string): string[] {
  const folder = place(path);
  if (!existsSync(folder) || isFile(folder)) return [];
  const inside = posix.relative("/site", path);
  const names = readdirSync(folder);
  if (inContent(`${inside}/`) || /(^|\/)node_modules(\/|$)/.test(inside)) return names;
  asked++;
  const git = spawnSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z", "--", inside || "."], { cwd: project, encoding: "utf8", maxBuffer: 1 << 28 });
  // Outside a repository, Git knows nothing.
  const files = (git.status === 0 ? git.stdout.split("\0") : filesIn(folder).map((name) => posix.join(inside, name)).filter((file) => !/(^|\/)node_modules\//.test(file)))
    .filter((file) => file && !/(^|\/)\.env/.test(file) && isFile(join(project, file)) && !inContent(file));
  for (const file of files) reads.add(file);
  const start = inside ? `${inside}/` : "";
  const there = new Set(files.map((file) => file.slice(start.length).split("/")[0]!));
  for (const name of names) if (!name.startsWith(".") && !there.has(name) && isFile(join(folder, name))) kept.set(start + name, true);
  return names.filter((name) => there.has(name));
}
let contentRoot = "";
const inContent = (inside: string): boolean => contentRoot !== "" && inside.startsWith(`${contentRoot}/`);
globalThis.micaHost = {
  exists: (path) => existsSync(place(path)),
  read: (path) => (isFile(place(path)) ? readFileSync(place(path)) : null),
  list: listOf,
  picture: (source) => (typeof source !== "string" ? source : isFile(place(source)) ? readFileSync(place(source)) : null),
};
process.cwd = () => "/site";

const entry = readdirSync(join(out, "server")).find((name) => name.startsWith("prerender-entry"));
if (!entry) throw new Error("Astro made no file prerender-entry in the bundle.");
// Astro's key for server islands, which a bundle cannot have: a new one in each build, or the one of the website. Without it, the same templates are the same bundle.
const start = join(out, "server", entry);
writeFileSync(start, withoutFolder(readFileSync(start, "utf8"), project).replace(/"key":"[A-Za-z0-9+/]{43}="/, `"key":"${"A".repeat(43)}="`));
rmSync(join(out, "server/.vite"), { recursive: true, force: true });
const renderer: Renderer = (await import(pathToFileURL(start).href)) as typeof Entry;
contentRoot = renderer.root;
const root = join(project, renderer.root);
const list = filesIn(root);

const others = collectionsOfOthers();
const sizes = await sizesOf(list.filter(isImage).sort());
writeFileSync(join(out, "others.txt"), others);
writeFileSync(join(out, "sizes.json"), JSON.stringify(sizes));

const texts = list.filter((path) => /\.(json|mdoc)$/.test(path)).map((path) => [path, readFileSync(join(root, path), "utf8")] as const);
for (const text of await renderer.open({ files: Object.fromEntries(texts), list, sizes, others })) say(text);

const problems: string[] = [];
/** Endpoints that do not work: nobody opens them in the preview. */
const silent: string[] = [];
const pages: string[] = [];
const routes = await renderer.paths();
let tried = 0, works = 0;
for (const { route, isPage, paths, error } of routes) {
  const note = (text: string): void => void (isPage ? problems : silent).push(text);
  if (error) note(`${route}: ${error}`);
  if (error || paths?.length) tried++;
  if (error) continue;
  const before = asked;
  let problem: string | null = null;
  for (const path of paths ?? []) {
    problem = await withLimit(renderer.render(path)).then(({ status, text }) => {
      pages.push(text);
      return status === 200 || route === "/404" ? null : `status ${status}`;
    }, String);
    if (problem) note(`${path}: ${problem}`);
    else if (path === paths![0]) works++;
    // The other pages of a route are like the first one. When it read a file, they can read others: the bundle needs all.
    if (problem || asked === before) break;
  }
}
say(`${works} of ${tried} routes work, by one page of each.`);
for (const problem of problems) say(`Does not work: ${problem}`);
for (const problem of silent) say(`Does not work, but it is no page: ${problem}`);
const untried = routes.filter(({ paths }) => paths === null).map(({ route }) => route);
if (untried.length > 0) say(`Not tried, because it has no getStaticPaths: ${untried.join(", ")}`);
const secrets = [...kept].filter(([, is]) => is).map(([path]) => path);
if (secrets.length > 0) say(`A template reads these files, and they are not in the preview because Git ignores them or they can hold a secret: ${secrets.join(", ")}`);
if (outside.size > 0) say(`A template reads these files, and they are not in the preview because they are not in the folder of the website: ${[...outside].join(", ")}`);
const styles = filesIn(join(out, "client")).filter((name) => name.endsWith(".css")).map((name) => readFileSync(join(out, "client", name), "utf8"));
const closed = closedHosts(pages, styles, hosts);
if (closed.length > 0) say(`The preview does not load from ${closed.join(", ")}. If the pages need this, name it: micaPreview({ hosts: ${JSON.stringify(closed)} }).`);

const files = [...reads].filter((path) => !inContent(path)).sort();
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
  astro: (need("./package.json") as { version: string }).version,
  files,
  problems,
};
writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 2));
// A package of the website can hold a timer or a connection open.
process.exit(0);

/** As on the server: a template can wait forever. */
function withLimit<T>(work: Promise<T>): Promise<T> {
  return Promise.race([work, new Promise<never>((_, fail) => setTimeout(() => fail(new Error("no answer within 30 seconds")), 30_000).unref())]);
}

/** The files in a folder and below, with `/` on each system. */
function filesIn(folder: string): string[] {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((one) => !one.isDirectory())
    .map((one) => relative(folder, join(one.parentPath, one.name)).split(sep).join("/"));
}

/** The collections that Mica does not edit, as Astro read them for this build. */
function collectionsOfOthers(): string {
  const devalue = need("devalue") as typeof import("devalue");
  const all = devalue.parse(readFileSync(store, "utf8")) as Map<string, unknown>;
  return devalue.stringify(new Map([...all].filter(([name]) => !(name in renderer.models) && !name.startsWith("meta:"))));
}

/** Width, height and format of each image of the content. The host can have only the pointer of one in Git LFS. */
async function sizesOf(names: string[]): Promise<Content["sizes"]> {
  const sharp = need("sharp") as Sharp;
  const found: Record<string, [number, number, string]> = {};
  let next = 0;
  const work = async (): Promise<void> => {
    for (let name = names[next++]; name !== undefined; name = names[next++]) {
      // Not an image, or the pointer of one: the host reads the file itself.
      const size = await sizeOf(sharp, join(root, name));
      if (size) found[name] = size;
    }
  };
  await Promise.all(Array.from({ length: 16 }, work));
  return Object.fromEntries(Object.entries(found).sort(([a], [b]) => (a < b ? -1 : 1)));
}
