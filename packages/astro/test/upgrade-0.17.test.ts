/** The script that changes the content of a site from 0.16 to the format of 0.17 (`setup/upgrade-0.17.mjs`). */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../setup/upgrade-0.17.mjs", import.meta.url));

describe("the script for the update to 0.17", () => {
  let root: string;
  const write = (path: string, text: string): void => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const read = (path: string): string => readFileSync(join(root, path), "utf8");
  const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
  const run = (...args: string[]): string => execFileSync(process.execPath, [script, root, ...args], { encoding: "utf8" });

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "mica-upgrade-"));
    const fields = { title: { kind: "text" }, cover: { kind: "media" }, track: { kind: "media" }, gallery: { kind: "media", multiple: true }, place: { kind: "coordinates" }, stops: { kind: "repeater", fields: { at: { kind: "location", localized: true } } } };
    write(".mica/schema.json", json({ locales: ["de", "en"], collections: { tours: { fields } }, singletons: {} }));
    write(
      "tours/ridge/index.json",
      json({
        title: "media/top.jpg",
        cover: { path: "media/top.jpg", alt: "The top" },
        track: "media/ridge.gpx",
        // Another field with the key of a media field.
        intro: { cover: "A long text. ".repeat(100) },
        gallery: [{ path: "media/top.jpg" }, { path: "media/top-copy.jpg" }, { path: "/media/logo.png" }],
      }),
    );
    write("tours/ridge/body.mdoc", '![Top](media/top.jpg)\n\nSee [the track](<media/my track.gpx>) and [us](/about).\n\n{% quote photo={path: "media/top.jpg", alt: "A"} /%}\n');
    write("tours/ridge/media/top.jpg", "top");
    write("tours/ridge/media/top-copy.jpg", "top");
    write("tours/ridge/media/ridge.gpx", "ridge");
    write("tours/ridge/media/my track.gpx", "my track");
    write("tours/ridge/media/map.svg", "a map that a script draws");
    write("media/logo.png", "logo");
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("changes nothing without --write", () => {
    const before = read("tours/ridge/index.json");
    const output = run();
    assert.match(output, /move {3}tours\/ridge\/media\/top\.jpg -> media\/tours\/ridge\/top\.jpg/);
    assert.match(output, /^stays {2}tours\/ridge\/media\/map\.svg$/m);
    assert.equal(read("tours/ridge/index.json"), before);
    assert.ok(existsSync(join(root, "tours/ridge/media/top.jpg")));
  });

  it("moves each file that content names, and changes its paths", () => {
    const output = run("--write");
    const top = "/media/tours/ridge/top.jpg";
    assert.deepEqual(JSON.parse(read("tours/ridge/index.json")), {
      title: "media/top.jpg",
      cover: { path: top, alt: "The top" },
      track: { path: "/media/tours/ridge/ridge.gpx" },
      intro: { cover: "A long text. ".repeat(100) },
      gallery: [{ path: top }, { path: top }, { path: "/media/logo.png" }],
    });
    assert.equal(
      read("tours/ridge/body.mdoc"),
      `![Top](${top})\n\nSee [the track](</media/tours/ridge/my%20track.gpx>) and [us](/about).\n\n{% quote photo={path: "${top}", alt: "A"} /%}\n`,
    );
    assert.equal(read("media/tours/ridge/top.jpg"), "top");
    assert.equal(read("media/tours/ridge/my track.gpx"), "my track");
    // The same bytes are one file, and the list that now has it two times is named.
    assert.ok(!existsSync(join(root, "media/tours/ridge/top-copy.jpg")));
    assert.ok(!existsSync(join(root, "tours/ridge/media/top-copy.jpg")));
    assert.match(output, /twice {2}\/media\/tours\/ridge\/top\.jpg in one list of tours\/ridge\/index\.json/);
    // The website uses this one, and no content does.
    assert.equal(read("tours/ridge/media/map.svg"), "a map that a script draws");
    assert.match(output, /that no content names, and that stay: 1\./);
  });

  it("puts all files directly into the library with --flat", () => {
    assert.match(run(), /needs no folders: --flat/);
    write("tours/peak/index.json", json({ cover: "media/top.jpg", track: "media/peak.gpx" }));
    write("tours/peak/media/top.jpg", "another top");
    write("tours/peak/media/peak.gpx", "peak");
    write("home/index.json", json({ cover: "media/Top.jpg" }));
    write("home/media/Top.jpg", "a third top");
    run("--write", "--flat");
    const paths = (file: string) => [...read(file).matchAll(/"path": "([^"]+)"/g)].map((match) => match[1]);
    // Three entries have their own "top.jpg", so each name gets its entry.
    assert.deepEqual(paths("tours/ridge/index.json"), ["/media/ridge-top.jpg", "/media/ridge.gpx", "/media/ridge-top.jpg", "/media/ridge-top.jpg", "/media/logo.png"]);
    assert.deepEqual(paths("tours/peak/index.json"), ["/media/peak-top.jpg", "/media/peak.gpx"]);
    assert.deepEqual(paths("home/index.json"), ["/media/home-Top.jpg"]);
    assert.equal(read("media/peak-top.jpg"), "another top");
    assert.match(read("tours/ridge/body.mdoc"), /!\[Top\]\(\/media\/ridge-top\.jpg\)/);
    assert.match(run("--flat"), /Would change 0 paths/);
  });

  it("gives files with the same bytes the shortest of their names", () => {
    write("activities/hiking/media/5ik9sevph_lake.jpg", "lake");
    write("activities/hiking/index.json", json({ cover: "media/5ik9sevph_lake.jpg" }));
    write("tours/lake/media/lake.jpg", "lake");
    write("tours/lake/index.json", json({ cover: "media/lake.jpg" }));
    // Shorter, but no content names it.
    write("tours/lake/media/l.jpg", "lake");
    assert.match(run("--write"), /that stay: 2\./);
    for (const file of ["activities/hiking/index.json", "tours/lake/index.json"]) assert.equal(JSON.parse(read(file)).cover.path, "/media/tours/lake/lake.jpg");
    assert.ok(!existsSync(join(root, "activities/hiking/media/5ik9sevph_lake.jpg")));
    assert.equal(read("tours/lake/media/l.jpg"), "lake");
  });

  it("keeps two files whose names differ only in the case", () => {
    write("media/tours/ridge/TOP.jpg", "another photo");
    run("--write");
    assert.equal(read("media/tours/ridge/TOP.jpg"), "another photo");
    assert.equal(read("media/tours/ridge/top-2.jpg"), "top");
    assert.equal(JSON.parse(read("tours/ridge/index.json")).cover.path, "/media/tours/ridge/top-2.jpg");
  });

  it("finds a file that content names in another case, where the disk does", (context) => {
    if (!existsSync(join(root, "tours/ridge/media/TOP.jpg"))) return context.skip("this disk tells the names apart");
    write("tours/ridge/body.mdoc", "![Top](media/Top.jpg)\n");
    run("--write");
    assert.equal(read("tours/ridge/body.mdoc"), "![Top](/media/tours/ridge/top.jpg)\n");
    assert.equal(read("media/tours/ridge/top.jpg"), "top");
  });

  it("writes a path that Markdoc reads, and keeps what follows it", () => {
    write("tours/ridge/media/IMG (1).jpg", "one");
    write("tours/ridge/media/plan(2).pdf", "plan");
    write("tours/ridge/body.mdoc", "![One](media/IMG%20%281%29.jpg)\n\n[Plan](media/plan(2).pdf#page=2)\n");
    run("--write");
    assert.equal(read("tours/ridge/body.mdoc"), "![One](/media/tours/ridge/IMG%20%281%29.jpg)\n\n[Plan](/media/tours/ridge/plan%282%29.pdf#page=2)\n");
    assert.equal(read("media/tours/ridge/IMG (1).jpg"), "one");
  });

  it("does not take files of another type, or empty ones, for the same file", () => {
    write("media/empty.gpx", "");
    write("media/ridge.xml", "ridge");
    write("tours/ridge/media/ridge.gpx", "ridge");
    write("tours/ridge/media/top.jpg", "");
    run("--write");
    const { cover, track } = JSON.parse(read("tours/ridge/index.json"));
    assert.deepEqual([cover.path, track.path], ["/media/tours/ridge/top.jpg", "/media/tours/ridge/ridge.gpx"]);
  });

  it("goes on after a run that stopped before it changed the content", () => {
    write("media/tours/ridge/top.jpg", "top");
    run("--write");
    assert.equal(JSON.parse(read("tours/ridge/index.json")).cover.path, "/media/tours/ridge/top.jpg");
    assert.ok(!existsSync(join(root, "tours/ridge/media/top.jpg")));
    assert.ok(!existsSync(join(root, "media/tours/ridge/top-2.jpg")));
  });

  it("changes the value of each language", () => {
    write("tours/lake/media/lake.jpg", "lake");
    write("tours/lake/index.json", json({ cover: { de: "media/lake.jpg", en: { path: "media/lake.jpg", alt: "media/lake.jpg" } } }));
    run("--write");
    const path = "/media/tours/lake/lake.jpg";
    assert.deepEqual(JSON.parse(read("tours/lake/index.json")).cover, { de: { path }, en: { path, alt: "media/lake.jpg" } });
  });

  it("changes each place to a GeoJSON Feature, with the longitude first", () => {
    const place = { lat: 47.37, lng: 8.54, zoom: 12 };
    write("tours/lake/index.json", json({ place, stops: [{ at: { de: { lat: 1, lng: 2 }, en: null } }], other: { lat: 1, lng: 2 } }));
    assert.match(run("--write"), /and 2 places in 3 files/);
    const feature = (coordinates: number[], properties = {}) => ({ type: "Feature", geometry: { type: "Point", coordinates }, properties });
    assert.deepEqual(JSON.parse(read("tours/lake/index.json")), {
      place: feature([8.54, 47.37], { zoom: 12 }),
      stops: [{ at: { de: feature([2, 1]), en: null } }],
      // Not a place in the model.
      other: { lat: 1, lng: 2 },
    });
    assert.match(run("--write"), /Changed 0 paths and 0 places/);
  });

  it("finds nothing to do in a second run", () => {
    run("--write");
    const before = read("tours/ridge/index.json");
    assert.match(run("--write"), /Changed 0 paths and 0 places in 0 files, and moved 0 files/);
    assert.equal(read("tours/ridge/index.json"), before);
  });
});
