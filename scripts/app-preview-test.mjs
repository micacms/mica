#!/usr/bin/env node
/**
 * Tests the preview bundle (decision record 60) with the example website: run `rush build` first.
 *
 *   node scripts/app-preview-test.mjs
 *
 * It copies the example with its installed packages, builds its pages and its bundle there, and then makes each page
 * from the bundle: it must be the page of the build. It also checks that a private variable does not get into the
 * bundle, that a second build gives the same bundle, that a changed draft shows, and that a draft with an error stops
 * nothing. Most of what the bundle uses of Astro has no public API, so an update of Astro can fail here.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const EXAMPLES = resolve(fileURLToPath(new URL("../examples", import.meta.url)));
const EXAMPLE = join(EXAMPLES, "company-site");
const SECRET = "private-value-of-the-test";
// Beside the example, so that its links to other folders of this repository work.
const work = mkdtempSync(join(EXAMPLES, ".preview-test-"));
// Outside the copy: Tailwind looks for class names in all its files.
const bundle = `${work}-bundle`;
process.on("exit", () => [work, bundle].forEach((folder) => rmSync(folder, { recursive: true, force: true })));
const filesOf = (folder) => readdirSync(folder, { recursive: true }).filter((name) => statSync(join(folder, name)).isFile()).sort();

function build(...args) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(work, "node_modules/astro/bin/astro.mjs"), "build", ...args], {
    cwd: work,
    encoding: "utf8",
    env: { ...process.env, ASTRO_TELEMETRY_DISABLED: "1", SITE_URL: "https://example.com", MICA_TEST_PRIVATE: SECRET, PUBLIC_MICA_TEST: "public-value" },
  });
  if (status !== 0) throw new Error(`astro build ${args.join(" ")} failed:\n${stdout}${stderr}`);
  return stdout;
}

cpSync(EXAMPLE, work, { recursive: true, filter: (path) => !/^(node_modules|dist|dist-app-preview|\.astro)$/.test(relative(EXAMPLE, path)) });
symlinkSync(join(EXAMPLE, "node_modules"), join(work, "node_modules"), "junction");
writeFileSync(
  join(work, "src/pages/variables.astro"),
  "---\nconst { MICA_TEST_PRIVATE: one } = import.meta.env;\nconst two = import.meta.env.MICA_TEST_PRIVATE;\n---\n<p>{one ?? \"no\"} {two ?? \"no\"} {import.meta.env.PUBLIC_MICA_TEST}</p>\n",
);

build();
const said = build("--config", "astro.app-preview.config.mjs");
assert.match(said, /\[app-preview\] (\d+) of \1 routes work/, said);
renameSync(join(work, "dist-app-preview"), bundle);
build("--config", "astro.app-preview.config.mjs");
const again = join(work, "dist-app-preview");
assert.deepEqual(filesOf(again), filesOf(bundle));
for (const name of filesOf(bundle)) {
  const bytes = readFileSync(join(bundle, name));
  assert.ok(bytes.equals(readFileSync(join(again, name))), `Two builds of the same templates differ in ${name}.`);
  assert.ok(!bytes.includes(SECRET), `${name} has the value of a private variable.`);
}

/** Runs the bundle as a host does. */
const { FORMAT } = await import(pathToFileURL(join(EXAMPLES, "../packages/astro/dist/app-preview/contract.js")).href);
const manifest = JSON.parse(readFileSync(join(bundle, "manifest.json"), "utf8"));
assert.equal(manifest.format, FORMAT);
assert.deepEqual(manifest.problems, []);
const content = join(work, manifest.root);
const list = filesOf(content).map((name) => name.replaceAll("\\", "/"));
const place = (path) => {
  const inside = path.slice("/site/".length);
  return inside === manifest.root || inside.startsWith(`${manifest.root}/`) ? join(work, inside) : join(bundle, "files", inside);
};
globalThis.micaHost = {
  exists: (path) => existsSync(place(path)),
  read: (path) => (existsSync(place(path)) && statSync(place(path)).isFile() ? readFileSync(place(path)) : null),
  list: (path) => (existsSync(place(path)) ? readdirSync(place(path)) : []),
  picture: () => null,
};
const texts = () => Object.fromEntries(list.filter((path) => /\.(json|mdoc)$/.test(path)).map((path) => [path, readFileSync(join(content, path), "utf8")]));
let started = 0;
async function start(options) {
  // Another address is another module: a renderer has one content.
  const renderer = await import(`${pathToFileURL(join(bundle, "server", manifest.entry)).href}?${started++}`);
  const left = await renderer.open({ files: texts(), list, sizes: JSON.parse(readFileSync(join(bundle, "sizes.json"), "utf8")), others: readFileSync(join(bundle, "others.txt"), "utf8"), ...options });
  return { renderer, left };
}

/** A page without what is different by design: the addresses of images and scripts, Mica's own script, and the marks of the templates. */
const plain = (html) =>
  html
    .replace(/ data-mica-fields="[^"]*"/g, "")
    .replace(/<script type="module"[^>]*>.*?<\/script>/gs, "")
    .replace(/<link rel="(?:stylesheet|modulepreload)"[^>]*>/g, "")
    .replace(/<style[^>]*>.*?<\/style>/gs, "")
    .replace(/(["\s,(])(?:https:\/\/example\.com)?\/(?:_astro|_media)\/[^"\s,)]*/g, "$1/file");
const { renderer } = await start({ plain: true });
const dist = join(work, "dist");
const fileOf = (path) => [path, join(path, "index.html"), `${path.replace(/\/$/, "")}.html`].map((name) => join(dist, decodeURI(name))).find((file) => existsSync(file) && statSync(file).isFile());
const paths = await renderer.paths(true);
assert.equal(paths.filter((path) => fileOf(path)).length, paths.length, "The build has not all pages.");
for (const path of paths) {
  const { text } = await renderer.render(path);
  if (path.startsWith("/variables")) assert.match(text, /no no public-value/);
  else {
    const [made, built] = [plain(text), plain(readFileSync(fileOf(path), "utf8"))];
    let at = 0;
    while (at < made.length && made[at] === built[at]) at++;
    assert.ok(made === built, `${path} is another page than in the build:\n${made.slice(Math.max(0, at - 100), at + 200)}\n--- in the build:\n${built.slice(Math.max(0, at - 100), at + 200)}`);
  }
}
assert.equal((await renderer.render("/not-there/")).status, 404);

/** A changed draft: it shows on its page. One with an error is left out, and stops nothing. */
const ID = "order-to-cash-review";
const FILE = `projects/${ID}/index.json`;
const project = JSON.parse(texts()[FILE]);
const own = paths.find((path) => path.replace(/\/$/, "").endsWith(`/${ID}`));
const changed = async (title) => {
  const { renderer: next } = await start({ tolerant: true });
  await next.change({ [FILE]: JSON.stringify({ ...project, title }) });
  return next;
};
const next = await changed({ ...project.title, en: "A title of the test" });
assert.match((await next.render(own)).text, /A title of the test/);
assert.ok(next.fixedPages().length > 0);
assert.deepEqual(next.documentsAt(own).map(({ document, id }) => `${document}/${id}`), [`projects/${ID}`]);
const broken = await changed(5);
assert.equal((await broken.render(own)).status, 404);
assert.equal((await broken.render("/")).status, 200);

console.log(`The bundle makes the ${paths.length} pages of the example website as its build does.`);
