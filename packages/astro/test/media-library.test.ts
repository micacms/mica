/** The script that moves the files of an existing site into the media library (`setup/media-library.mjs`). */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../setup/media-library.mjs", import.meta.url));

describe("the media library script", () => {
  let root: string;
  const write = (path: string, text: string): void => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const read = (path: string): string => readFileSync(join(root, path), "utf8");
  const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
  const run = (...args: string[]): string => execFileSync(process.execPath, [script, root, ...args], { encoding: "utf8" });

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "mica-media-library-"));
    const fields = { title: { kind: "text" }, cover: { kind: "media" }, track: { kind: "media" }, gallery: { kind: "media", multiple: true } };
    write(".mica/schema.json", json({ collections: { tours: { fields } }, singletons: {} }));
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
    assert.match(run(), /move {3}tours\/ridge\/media\/top\.jpg -> media\/tours\/ridge\/top\.jpg/);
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

  it("finds nothing to do in a second run", () => {
    run("--write");
    const before = read("tours/ridge/index.json");
    assert.match(run("--write"), /Changed 0 paths in 0 files, and moved 0 files/);
    assert.equal(read("tours/ridge/index.json"), before);
  });
});
