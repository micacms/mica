#!/usr/bin/env node
/**
 * Changes the content of a site from Mica 0.16 to the format of 0.17 (`upgrade-0.17.md`):
 *
 *   node node_modules/@micacms/astro/setup/upgrade-0.17.mjs <content root>           shows what would change
 *   node node_modules/@micacms/astro/setup/upgrade-0.17.mjs <content root> --write   changes it
 *   … --flat   puts the files directly into `media/`, without folders: for a site with fewer than 100 files
 *
 * Files that content uses go into the media library, `media/` at the content root: `tours/elbrus/media/top.jpg` becomes
 * `media/tours/elbrus/top.jpg`. A file that no content names stays where it is.
 * A media field that holds only a path becomes `{ "path": "…" }`, and a place of `{ lat, lng }` a GeoJSON Feature.
 * Files with the same bytes become one file, with the shortest of their names. A line that starts with `twice` names a
 * list that then has a file two times. A second run finds nothing to do, and a run after one that stopped goes on: the
 * old files go last.
 */

import { createHash } from "node:crypto";
import { constants, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import { argv, exit } from "node:process";

const root = argv[2] && resolve(argv[2]);
const write = argv.includes("--write");
const flat = argv.includes("--flat");
if (!root || !existsSync(join(root, ".mica/schema.json"))) {
  console.error("Give the content root: the folder that has .mica/schema.json.");
  exit(1);
}

const filesIn = (folder) =>
  readdirSync(join(root, folder), { withFileTypes: true }).flatMap((item) => {
    const path = posix.join(folder, item.name);
    if (item.name.startsWith(".")) return [];
    return item.isDirectory() ? filesIn(path) : item.isFile() ? [path] : [];
  });
const hashOf = (path) => createHash("sha256").update(readFileSync(join(root, path))).digest("hex");
/** Paths that are one file on a disk that does not tell `Top.jpg` from `top.jpg`, as on macOS and Windows. */
const keyOf = (path) => path.normalize("NFC").toLowerCase();

const all = filesIn("");
const names = new Set(all);
const byKey = new Map(all.map((path) => [keyOf(path), path]));

/** A path as the content has it, as the real path from the content root; null when it names no file there. */
function fileOf(target, folder) {
  if (/^[a-z][a-z0-9+.-]*:|^\/\/|^#/i.test(target)) return null;
  const path = target.startsWith("/") ? posix.normalize(target.slice(1)) : posix.join(folder, target);
  if (names.has(path)) return path;
  const other = byKey.get(keyOf(path));
  // Another spelling names the file only where the disk says so.
  return other && existsSync(join(root, path)) ? other : null;
}

/** The keys of the media fields and of the places in the model, at any depth. */
const mediaKeys = new Set();
const placeKeys = new Set();
const model = JSON.parse(readFileSync(join(root, ".mica/schema.json"), "utf8"));
const locales = new Set(model.locales ?? []);
(function collect(node) {
  if (node === null || typeof node !== "object") return;
  for (const [key, value] of Object.entries(node)) {
    if (value?.kind === "media") mediaKeys.add(key);
    if (value?.kind === "coordinates" || value?.kind === "location") placeKeys.add(key);
    collect(value);
  }
})(model);

/** The new path of each used file, the new files of the library, and its file for each content. */
const moved = new Map();
const created = new Set();
const byContent = new Map();
const taken = new Set();
/** The same bytes with another extension are another type of file, and an empty file is the same as none. */
const contentOf = (path) => (statSync(join(root, path)).size === 0 ? path : `${posix.extname(path).toLowerCase()} ${hashOf(path)}`);
for (const path of all.filter((one) => one.startsWith("media/"))) {
  taken.add(keyOf(path));
  byContent.set(contentOf(path), path);
}

/** The path of a file without the folder `media` in the entry, because the library is that folder now. */
const partsOf = (path) => path.split("/").filter((part, index, parts) => part !== "media" || index === parts.length - 1);
/** Names that more than one entry uses for its file, with `--flat`: each file then gets the ID of its entry, `ridge-cover.jpg`. */
const shared = new Set();
function wantedPath(path) {
  const parts = partsOf(path);
  if (!flat) return posix.join("media", ...parts);
  // Without the collection. A file of a singleton has the name of the singleton in its place.
  const name = shared.has(keyOf(parts.at(-1))) ? (parts.length > 2 ? parts.slice(1) : parts).join("-") : parts.at(-1);
  return posix.join("media", name);
}

function newPath(path) {
  if (moved.has(path)) return moved.get(path);
  let to = path;
  if (!path.startsWith("media/")) {
    const content = contentOf(path);
    to = byContent.get(content);
    if (!to) {
      const wanted = wantedPath(path);
      const extension = posix.extname(wanted);
      to = wanted;
      for (let n = 2; taken.has(keyOf(to)); n++) to = `${wanted.slice(0, wanted.length - extension.length)}-${n}${extension}`;
      taken.add(keyOf(to));
      created.add(to);
      byContent.set(content, to);
    }
  }
  moved.set(path, to);
  return to;
}

const same = (text) => text;
/** A path in Markdoc: these characters end it or have a meaning of their own. */
const encodePath = (path) => encodeURI(path).replace(/[()#?]/g, (character) => `%${character.charCodeAt(0).toString(16)}`);

let changed = 0;
let paths = 0;
let places = 0;
const used = new Set();
/** What gives a file its new path. The first round only finds the files that content names. */
let pathFor = (path) => (used.add(path), path);
const texts = all.filter((path) => (path.endsWith("/index.json") || path.endsWith(".mdoc")) && !path.startsWith("media/"));
/** A text file as it is, and as it must be. */
function change(file) {
  const folder = posix.dirname(file);
  const before = readFileSync(join(root, file), "utf8");
  const swap = (target, decode, encode) => {
    let plain;
    try {
      plain = decode(target);
    } catch {
      return target;
    }
    const path = fileOf(plain, folder);
    if (!path || plain === `/${pathFor(path)}`) return target;
    paths++;
    return encode(`/${pathFor(path)}`);
  };
  /** `inMedia` and `inPlace`: below the key of such a field, also in a language of it. */
  const swapIn = (value, inMedia, inPlace) => {
    if (typeof value === "string") return inMedia && fileOf(value, folder) ? { path: swap(value, same, same) } : value;
    if (Array.isArray(value)) return value.map((item) => swapIn(item, inMedia, inPlace));
    if (value === null || typeof value !== "object") return value;
    if (inPlace && typeof value.lat === "number" && typeof value.lng === "number") {
      places++;
      const { lat, lng, ...properties } = value;
      // GeoJSON has the longitude first.
      return { type: "Feature", geometry: { type: "Point", coordinates: [lng, lat] }, properties };
    }
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => {
        if (key === "path" && typeof item === "string") return [key, swap(item, same, same)];
        // The value of one language of a localized field.
        const inside = locales.has(key);
        return [key, swapIn(item, mediaKeys.has(key) || (inside && inMedia), placeKeys.has(key) || (inside && inPlace))];
      }),
    );
  };
  let after = before;
  if (file.endsWith(".json")) {
    const data = JSON.parse(before);
    const next = JSON.stringify(swapIn(data, false, false), null, 2);
    // A file without a change keeps its bytes.
    if (next !== JSON.stringify(data, null, 2)) after = `${next}\n`;
  } else {
    // A text in a tag: `path: "…"` or `src="…"`.
    const inTag = /(\b[\w-]+\s*[=:]\s*")((?:[^"\\]|\\.)*)"/g;
    after = after.replace(/\{%[\s\S]*?%\}/g, (tag) =>
      tag.replace(inTag, (_all, start, target) => start + swap(target, (raw) => JSON.parse(`"${raw}"`), (path) => JSON.stringify(path).slice(1, -1)) + '"'),
    );
    // `](path)`, `](<path>)` and `[name]: path`. An address keeps what follows the path, such as `#page=2`.
    const address = (_all, start, target) => {
      const [, path, rest] = /^([^?#]*)([\s\S]*)$/.exec(target);
      return start + swap(path, decodeURIComponent, encodePath) + rest;
    };
    after = after.replace(/(\]\(\s*<|^\s{0,3}\[[^\]\n]+\]:\s*<)([^>\n]+)/gm, address);
    after = after.replace(/(\]\(\s*|^\s{0,3}\[[^\]\n]+\]:\s*)((?:[^()\s<>]|\([^()\s<>]*\))+)/gm, address);
  }
  return [before, after];
}

texts.forEach(change);
paths = places = 0;
// The shortest name goes first, so that files with the same bytes get it: `top.jpg`, not `top-copy.jpg`.
const nameLength = (path) => posix.basename(path).length;
const sorted = [...used].sort((a, b) => nameLength(a) - nameLength(b) || (a < b ? -1 : 1));
const contentByName = new Map();
for (const path of sorted.filter((one) => !one.startsWith("media/"))) {
  const name = keyOf(posix.basename(path));
  const content = contentOf(path);
  if ((contentByName.get(name) ?? content) !== content) shared.add(name);
  contentByName.set(name, content);
}
for (const path of sorted) newPath(path);
pathFor = newPath;
const writes = [];
for (const file of texts) {
  const [before, after] = change(file);
  if (after !== before) {
    changed++;
    writes.push([file, after]);
    if (file.endsWith(".json")) reportTwice(file, JSON.parse(after));
  }
}

/** Two files with the same bytes were one photo twice in a list: only a person can say if one of them must go. */
function reportTwice(file, value) {
  if (value === null || typeof value !== "object") return;
  if (Array.isArray(value)) {
    const listed = value.map((item) => item?.path).filter((path) => typeof path === "string");
    for (const path of new Set(listed.filter((path, index) => listed.indexOf(path) !== index))) console.log(`twice  ${path} in one list of ${file}`);
  }
  for (const item of Object.values(value)) reportTwice(file, item);
}

const moves = [...moved].filter(([from, to]) => from !== to);
/** The file that a new file of the library comes from: the first one with these bytes. */
const sources = new Map([...moves].reverse().map(([from, to]) => [to, from]));
const isMove = ([from, to]) => created.has(to) && sources.get(to) === from;

if (!write) for (const move of moves) console.log(`${isMove(move) ? "move  " : "merge "} ${move[0]} -> ${move[1]}`);
else {
  // Copies, then texts, then the old files: a run that stops loses nothing.
  for (const [from, to] of moves.filter(isMove)) {
    mkdirSync(dirname(join(root, to)), { recursive: true });
    copyFileSync(join(root, from), join(root, to), constants.COPYFILE_EXCL);
  }
  for (const [file, text] of writes) writeFileSync(join(root, file), text);
  for (const [from, to] of moves) {
    if (hashOf(from) !== hashOf(to)) throw new Error(`${to} is not the same as ${from}. The old file stays.`);
    rmSync(join(root, from));
    try {
      rmdirSync(dirname(join(root, from)));
    } catch {
      // Other files are in the folder.
    }
  }
}

if (!write && !flat && used.size > 0 && used.size < 100 && ![...taken].some((path) => !created.has(path) && path.split("/").length > 2)) {
  console.log(`A library of ${used.size} files needs no folders: --flat puts them directly into media/.`);
}
const merged = moves.filter((move) => !isMove(move)).length;
const left = all.filter((path) => path.includes("/media/") && !path.startsWith("media/") && !moved.has(path));
if (!write) for (const path of left) console.log(`stays  ${path}`);
console.log(
  `${write ? "Changed" : "Would change"} ${paths} paths and ${places} places in ${changed} files, and ${write ? "moved" : "would move"} ${moves.length} files` +
    `${merged > 0 ? `, ${merged} of them the same as another one` : ""}. ` +
    `Files beside entries that no content names, and that stay: ${left.length}.`,
);
