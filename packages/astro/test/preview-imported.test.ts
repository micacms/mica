/** The live preview marks the JSON files of the content that code imports itself. */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";

import { collection, defineSite, id, number, object, singleton, text } from "@micacms/core/internal";

import { importedPlugin, markImported, previewModel } from "../src/preview/imported.js";
import { splitMarkers } from "../src/preview/markers.js";

const site = defineSite({
  collections: { projects: collection({ label: "Projects", fields: { title: text(), id: id() } }) },
  singletons: { labels: singleton({ label: "Labels", fields: { filter: object({ label: "Filter", fields: { all: text() } }), count: number() } }) },
});

describe("imported content", async () => {
  // As Vite names a file: without links in its path.
  const root = realpathSync(await mkdtemp(join(tmpdir(), "mica-imported-")));
  after(() => rm(root, { recursive: true, force: true }));
  previewModel(root, site);

  it("marks the texts of a singleton, and only them", () => {
    const marked = JSON.parse(markImported(join(root, "labels/index.json"), JSON.stringify({ filter: { all: "All" }, count: 3 }))!) as { filter: { all: string }; count: number };
    assert.deepEqual(splitMarkers(marked.filter.all), { text: "All", markers: [{ document: "labels", id: "labels", path: "filter.all" }] });
    assert.equal(marked.count, 3);
  });

  it("marks the texts of an entry with its ID", () => {
    const marked = JSON.parse(markImported(join(root, "projects/tower/index.json"), JSON.stringify({ title: "Tower" }))!) as { title: string };
    assert.deepEqual(splitMarkers(marked.title).markers, [{ document: "projects", id: "tower", path: "title" }]);
  });

  it("leaves other files as they are", () => {
    for (const path of ["labels/other.json", "projects/index.json", "projects/tower/data.json", "unknown/index.json", ".mica/schema.json", "../labels/index.json"]) {
      assert.equal(markImported(join(root, path), "{}"), null, path);
    }
  });

  it("gives Vite the marked file, and leaves a broken one to Vite", async () => {
    const { load } = importedPlugin();
    const file = join(root, "labels/index.json");
    await mkdir(join(root, "labels"));
    await writeFile(file, '{"filter":{"all":"All"}}');
    assert.match((await load(file))!, /All\u2064/);
    await writeFile(file, '{"filter":');
    assert.equal(await load(file), null);
    assert.equal(await load(join(root, "labels/missing/index.json")), null);
  });
});
