import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { Drafts, inside } from "../src/app-preview/drafts.js";

const sharp = (file: string) => ({ metadata: async () => (file.endsWith("bad.jpg") ? Promise.reject(new Error("no image")) : { width: 30, height: 20, format: "jpeg", orientation: 6 }) });

test("a change of the content is a new version, with the files that changed", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "mica-drafts-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "media"));
  writeFileSync(join(root, "a.json"), "{}");
  writeFileSync(join(root, "media/one.jpg"), "1");
  writeFileSync(join(root, "media/bad.jpg"), "pointer");

  const drafts = new Drafts(root, sharp);
  assert.equal(await drafts.look(), true);
  const first = drafts.version;
  assert.deepEqual(drafts.list, ["a.json", "media/bad.jpg", "media/one.jpg"]);
  // The photo lies on its side; the pointer has no size.
  assert.deepEqual(drafts.sizes, { "media/one.jpg": [20, 30, "jpeg"] });

  assert.equal(await drafts.look(), false);
  // The file of a save that is not complete.
  writeFileSync(join(root, "a.json.mica-12-3"), '{"title":"A"}');
  assert.equal(await drafts.look(), false);
  assert.equal(drafts.version, first);

  renameSync(join(root, "a.json.mica-12-3"), join(root, "a.json"));
  assert.equal(await drafts.look(), true);
  assert.deepEqual(drafts.changedSince(first), ["a.json"]);
  const second = drafts.version;

  rmSync(join(root, "media/one.jpg"));
  assert.equal(await drafts.look(), true);
  assert.deepEqual(drafts.changedSince(second), ["media/one.jpg"]);
  assert.deepEqual(drafts.changedSince(first)?.sort(), ["a.json", "media/one.jpg"]);
  assert.deepEqual(drafts.sizes, {});

  // A watcher names what changed: the rest stays as it was.
  const third = drafts.version;
  writeFileSync(join(root, "b.json"), "{}");
  writeFileSync(join(root, "c.json"), "{}");
  assert.equal(await drafts.look(["b.json", "a.json", "b.json.mica-12-4"]), true);
  assert.deepEqual(drafts.changedSince(third), ["b.json"]);
  assert.deepEqual(drafts.list, ["a.json", "b.json", "media/bad.jpg"]);
  rmSync(join(root, "a.json"));
  assert.equal(await drafts.look(["a.json"]), true);
  assert.deepEqual(drafts.list, ["b.json", "media/bad.jpg"]);
  // A folder stands for all its files, so it looks at everything.
  mkdirSync(join(root, "new"));
  writeFileSync(join(root, "new/index.json"), "{}");
  assert.equal(await drafts.look(["new"]), true);
  assert.deepEqual(drafts.list, ["b.json", "c.json", "media/bad.jpg", "new/index.json"]);
  // A version of another process: the page must load again.
  assert.equal(drafts.changedSince("other-1"), null);
});

test("a request cannot leave the folder", () => {
  assert.equal(inside("/a/b.css"), "/a/b.css");
  assert.equal(inside("/a/../b.css"), "/b.css");
  assert.equal(inside("/../../etc/passwd"), "/etc/passwd");
  for (const path of ["../x", "/.env", "/a/.git/config", "..\\..\\x", "/a\0.css"]) assert.equal(inside(path), null, path);
});
