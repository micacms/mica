#!/usr/bin/env node
/**
 * Tests the preview bundle (decision record 60) with the example website: run `rush build` first.
 *
 *   node scripts/app-preview-test.mjs
 *
 * It copies the example with its installed packages, builds its pages and its bundle there, and then makes each page
 * from the bundle: it must be the page of the build. It also checks that a private variable does not get into the
 * bundle, that another checkout gives the same bundle, that a changed draft shows, and that a draft with an error stops
 * nothing. Most of what the bundle uses of Astro has no public API, so an update of Astro can fail here.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { BUNDLE, comparePages, filesOf, openBundle } from "./preview-bundle.mjs";

const EXAMPLES = resolve(fileURLToPath(new URL("../examples", import.meta.url)));
const EXAMPLE = join(EXAMPLES, "company-site");
const SECRET = "private-value-of-the-test";
// Beside the example, so that its links to other folders of this repository work.
const work = mkdtempSync(join(EXAMPLES, ".preview-test-"));
// The same website in another folder: its bundle must be the same.
const other = `${work}-other`;
const bundle = join(work, BUNDLE);
process.on("exit", () => [work, other].forEach((folder) => rmSync(folder, { recursive: true, force: true })));

function run(cwd, script, ...args) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [script, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ASTRO_TELEMETRY_DISABLED: "1", SITE_URL: "https://example.com", MICA_TEST_PRIVATE: SECRET, PUBLIC_MICA_TEST: "public-value" },
  });
  if (status !== 0) throw new Error(`${script} ${args.join(" ")} failed:\n${stdout}${stderr}`);
  return stdout;
}
const build = (cwd) => run(cwd, join(EXAMPLES, "../apps/local-editor/dist/cli.js"), "preview", "build");

for (const folder of [work, other]) {
  cpSync(EXAMPLE, folder, { recursive: true, filter: (path) => !/^(node_modules|dist|\.astro)$/.test(relative(EXAMPLE, path)) });
  // A folder of its own with links in it: the build of the bundle writes into it.
  mkdirSync(join(folder, "node_modules"));
  for (const name of readdirSync(join(EXAMPLE, "node_modules"))) if (!name.startsWith(".")) symlinkSync(realpathSync(join(EXAMPLE, "node_modules", name)), join(folder, "node_modules", name), "junction");
  writeFileSync(
    join(folder, "src/pages/variables.astro"),
  "---\nconst { MICA_TEST_PRIVATE: one } = import.meta.env;\nconst two = import.meta.env.MICA_TEST_PRIVATE;\n---\n<p>{one ?? \"no\"} {two ?? \"no\"} {import.meta.env.PUBLIC_MICA_TEST}</p>\n",
  );
}

run(work, join(work, "node_modules/astro/bin/astro.mjs"), "build");
const said = build(work);
assert.match(said, /\[mica preview\] (\d+) of \1 routes work/, said);
build(other);
const again = join(other, BUNDLE);
assert.deepEqual(filesOf(again), filesOf(bundle));
for (const name of filesOf(bundle)) {
  const bytes = readFileSync(join(bundle, name));
  assert.ok(!bytes.includes(resolve(EXAMPLES, "..")), `The folder of this computer is in ${name}`);
  assert.ok(bytes.equals(readFileSync(join(again, name))), `Two folders with the same website give another ${name}.`);
  assert.ok(!bytes.includes(SECRET), `${name} has the value of a private variable.`);
}

const { FORMAT } = await import(pathToFileURL(join(EXAMPLES, "../packages/astro/dist/app-preview/contract.js")).href);
const { manifest, texts, start } = openBundle(work);
assert.equal(manifest.format, FORMAT);
assert.deepEqual(manifest.problems, []);
const { renderer } = await start({ plain: true });
const isOwn = (path) => path.startsWith("/variables");
const paths = await comparePages(renderer, join(work, "dist"), isOwn);
assert.match((await renderer.render(paths.find(isOwn))).text, /no no public-value/);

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
