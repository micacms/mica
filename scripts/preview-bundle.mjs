#!/usr/bin/env node
/**
 * Makes the pages of an Astro project from its preview bundle, as a host does (decision record 60).
 *
 *   node scripts/preview-bundle.mjs <project> [folder of the build] [path] [text]
 *
 * As a command, it compares each page with the one of the project's `astro build`: they must be the same. A page that
 * the build does not make must have the text.
 */

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const BUNDLE = "node_modules/.mica/preview-bundle";
export const filesOf = (folder) => readdirSync(folder, { recursive: true }).filter((name) => statSync(join(folder, name)).isFile()).sort();
const isFile = (path) => existsSync(path) && statSync(path).isFile();

/** The bundle of a project, and `start`, which gives a renderer with the content of now. */
export function openBundle(project) {
  const bundle = join(project, BUNDLE);
  const read = (name) => readFileSync(join(bundle, name), "utf8");
  const manifest = JSON.parse(read("manifest.json"));
  const content = join(project, manifest.root);
  const list = filesOf(content).map((name) => name.replaceAll("\\", "/"));
  const place = (path) => {
    const inside = path.replace(/^\/site\/?/, "");
    return inside === manifest.root || inside.startsWith(`${manifest.root}/`) ? join(project, inside) : join(bundle, "files", inside);
  };
  globalThis.micaHost = {
    exists: (path) => existsSync(place(path)),
    read: (path) => (isFile(place(path)) ? readFileSync(place(path)) : null),
    list: (path) => (existsSync(place(path)) ? readdirSync(place(path)) : []),
    picture: () => null,
  };
  const texts = () => Object.fromEntries(list.filter((path) => /\.(json|mdoc)$/.test(path)).map((path) => [path, readFileSync(join(content, path), "utf8")]));
  let started = 0;
  async function start(options) {
    // Another address is another module: a renderer has one content.
    const renderer = await import(`${pathToFileURL(join(bundle, "server", manifest.entry)).href}?${started++}`);
    const left = await renderer.open({ files: texts(), list, sizes: JSON.parse(read("sizes.json")), others: read("others.txt"), ...options });
    return { renderer, left };
  }
  return { bundle, manifest, texts, start };
}

/** A page without what is different by design: the addresses of images and scripts, Mica's own script, the marks of the templates, and the words of a redirect. */
const OWN = /<script type="module"[^>]*>.*?<\/script>|<link rel="(?:stylesheet|modulepreload)"[^>]*>|<style[^>]*>.*?<\/style>| data-mica-fields="[^"]*"/gs;
const REDIRECT = /^<!doctype html>.*<meta http-equiv="refresh" content="\d;url=([^"]*)">.*$/s;
const plain = (html) => html.split(OWN).join("").replace(/(["\s,(])(?:https:\/\/example\.com)?(?:\/base)?\/(?:_astro|_media)\/[^"\s,)]*/g, "$1/file").replace(REDIRECT, "To $1");

/** Compares each page with the one in `dist`. `skip` leaves out paths. Returns the paths. */
export async function comparePages(renderer, dist, skip = () => false) {
  const routes = await renderer.paths();
  assert.deepEqual(routes.filter(({ error }) => error), []);
  const paths = [...new Set(routes.flatMap(({ paths }) => paths ?? []))];
  const fileOf = (path) => [path, join(path, "index.html"), `${path.replace(/\/$/, "")}.html`].map((name) => join(dist, decodeURI(name))).find(isFile);
  for (const path of paths.filter((one) => !skip(one))) {
    const file = fileOf(path.replace(/^\/base(?=\/|$)/, ""));
    assert.ok(file, `The build has no page ${path}.`);
    const { text } = await renderer.render(path);
    const [made, built] = [plain(text), plain(readFileSync(file, "utf8"))];
    let at = 0;
    while (at < made.length && made[at] === built[at]) at++;
    assert.ok(made === built, `${path} is another page than in the build:\n${made.slice(Math.max(0, at - 100), at + 200)}\n--- in the build:\n${built.slice(Math.max(0, at - 100), at + 200)}`);
  }
  assert.equal((await renderer.render("/not-there/")).status, 404);
  return paths;
}

if (import.meta.filename === resolve(process.argv[1] ?? "")) {
  const [project, dist = join(project, "dist"), path, text] = process.argv.slice(2);
  const [folder, built] = [resolve(project), resolve(dist)];
  // As on a host.
  process.cwd = () => "/site";
  const { start } = openBundle(folder);
  const { renderer } = await start({ plain: true });
  const paths = await comparePages(renderer, built);
  if (path) assert.ok((await renderer.render(path)).text.includes(text), `${path} does not say: ${text}`);
  console.log(`The bundle makes the ${paths.length} pages as the build does: ${paths.join(" ")}`);
  // A page can hold a timer.
  process.exit(0);
}
