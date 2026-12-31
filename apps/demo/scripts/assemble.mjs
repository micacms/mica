/**
 * Puts the editor, the templates and the content of the example website beside the page of the demo, in `dist`:
 * `admin/` the editor as `@micacms/editor-ui` built it, `templates/` the bundle of `mica preview build`, `content/` the
 * photos. The files that a page of the website loads are at the root, as on a website.
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "vite";

import { dependencyRoots, formatNotices, readPackage } from "../../../scripts/third-party-notices.mjs";

const { resolve } = createRequire(import.meta.url);
const packageOf = (name) => dirname(resolve(`${name}/package.json`));
const dist = fileURLToPath(new URL("../dist", import.meta.url));
const website = packageOf("@micacms/example-portfolio");
const editor = join(packageOf("@micacms/editor-ui"), "dist");
const bundle = join(website, "node_modules/.mica/preview-bundle");
const content = join(website, "content");

execFileSync(process.execPath, [join(website, "node_modules/@micacms/editor/dist/cli.js"), "preview", "build"], { cwd: website, stdio: "inherit" });

// One file without imports, and with a name that stays: a browser compares the service worker by its address.
await build({
  configFile: false,
  logLevel: "warn",
  build: { outDir: dist, emptyOutDir: false, lib: { entry: fileURLToPath(new URL("../src/service-worker.ts", import.meta.url)), formats: ["iife"], name: "demo", fileName: () => "service-worker.js" } },
});

const filter = (file) => !file.endsWith(".map");
cpSync(editor, join(dist, "admin"), { recursive: true, filter });
cpSync(join(editor, "brand"), join(dist, "brand"), { recursive: true });
cpSync(join(bundle, "client"), dist, { recursive: true });
cpSync(join(bundle, "server"), join(dist, "templates"), { recursive: true });
for (const file of ["manifest.json", "others.txt"]) cpSync(join(bundle, file), join(dist, "templates", file));

// The licenses of the packages in the templates require their notices. The bundle names the file of each part in a comment.
const named = new Set(["maplibre-gl"]);
for (const one of readdirSync(join(bundle, "server"), { recursive: true, withFileTypes: true })) {
  if (!one.isFile() || !one.name.endsWith(".mjs")) continue;
  for (const [, name] of readFileSync(join(one.parentPath, one.name), "utf8").matchAll(/^\/\/.*\bnode_modules\/((?:@[^/\s]+\/)?[^/.\s][^/\s]*)\//gm)) named.add(name);
}
if (!named.has("astro")) throw new Error("The bundle of the templates does not name its packages any more, so their notices are not known.");
const packages = dependencyRoots(website).map((folder) => ({ folder, ...readPackage(folder) }));
const bundled = packages.filter(({ name }) => named.has(name));
const missing = [...named].filter((name) => !bundled.some((one) => one.name === name));
if (missing.length > 0) throw new Error(`No package for the notices of ${missing.join(", ")}.`);
// MapLibre ships its dependencies inside its own files.
const inMapLibre = bundled.filter(({ name }) => name === "maplibre-gl").flatMap(({ folder }) => dependencyRoots(folder).map(readPackage));
writeFileSync(join(dist, "templates/THIRD_PARTY_NOTICES.txt"), formatNotices([...bundled, ...inMapLibre]));

const sizes = JSON.parse(readFileSync(join(bundle, "sizes.json"), "utf8"));
const example = { texts: {}, media: {} };
for (const one of readdirSync(content, { recursive: true, withFileTypes: true })) {
  if (!one.isFile() || one.name === ".DS_Store") continue;
  const file = join(one.parentPath, one.name);
  const path = relative(content, file).split(sep).join("/");
  const bytes = readFileSync(file);
  if (/\.(json|mdoc)$/.test(path)) {
    example.texts[path] = bytes.toString("utf8");
    continue;
  }
  // As `digestOf` in `src/memory.ts`.
  const digest = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
  example.media[path] = { size: bytes.length, digest, ...(sizes[path] ? { dimensions: sizes[path] } : {}) };
  mkdirSync(dirname(join(dist, "content", path)), { recursive: true });
  cpSync(file, join(dist, "content", path));
}
writeFileSync(join(dist, "templates/content.json"), JSON.stringify(example));
console.log(`The demo is in dist: ${Object.keys(example.texts).length} texts and ${Object.keys(example.media).length} other files.`);
