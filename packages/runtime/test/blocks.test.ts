/** Saves of a `blocks()` field on real files: the example is the format fixture `blocks` of `@micacms/core`. */

import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";

import { readManifest } from "@micacms/core/internal";

import { contentFiles, createContentStore, type ContentStore } from "../src/index.js";
import { schemaStats } from "../src/lib/schema-stats.js";

const FIXTURE = join(import.meta.dirname, "../../core/test/fixtures/format/blocks");
const { site } = readManifest(JSON.parse(readFileSync(join(FIXTURE, "model.json"), "utf8")));

let root = "";
let store: ContentStore;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "mica-blocks-"));
  cpSync(join(FIXTURE, "content"), root, { recursive: true });
  store = createContentStore(site, contentFiles({ root }));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

type Page = Record<string, unknown> & { parts: Array<Record<string, unknown>> };
const read = async (id = "home") => (await store.get("pages", id))!.data as Page;
const documents = (id = "home") => readdirSync(join(root, "pages", id)).filter((name) => name.endsWith(".mdoc"));
const stored = (id = "home") => JSON.parse(readFileSync(join(root, "pages", id, "index.json"), "utf8")) as Page;

describe("saving a blocks() field", () => {
  it("changes nothing without an edit", async () => {
    const before = readFileSync(join(root, "pages/home/index.json"), "utf8");
    await store.save("pages", { id: "home", data: await read() });
    assert.equal(readFileSync(join(root, "pages/home/index.json"), "utf8"), before);
    assert.deepEqual(documents(), ["parts.k7f3a9.text.mdoc"]);
  });

  it("deletes the rich text of a block that is removed or empty", async () => {
    const data = await read();
    await store.save("pages", { id: "home", data: { ...data, parts: data.parts.map((part) => ({ ...part, text: null })) } });
    assert.deepEqual(documents(), []);
    await store.save("pages", { id: "home", data });
    await store.save("pages", { id: "home", data: { ...data, parts: [data.parts[0]] } });
    assert.deepEqual(documents(), []);
  });

  describe("with a block that the field does not permit", () => {
    const video = { _key: "kother", _block: "video", clip: "film.mp4" };
    beforeEach(() => {
      const data = stored();
      data.parts.push(video);
      writeFileSync(join(root, "pages/home/index.json"), JSON.stringify(data));
      writeFileSync(join(root, "pages/home/parts.kother.text.mdoc"), "Text of a newer model.\n");
    });

    it("keeps its values and its files, also under a new ID", async () => {
      await store.save("pages", { id: "home", data: { ...(await read()), title: "Start" } });
      assert.deepEqual(stored().parts[2], video);
      assert.ok(documents().includes("parts.kother.text.mdoc"));
      await store.save("pages", { id: "home", data: { ...(await read()), id: "start" } });
      assert.deepEqual(stored("start").parts[2], video);
      assert.deepEqual(documents("start").sort(), ["parts.k7f3a9.text.mdoc", "parts.kother.text.mdoc"]);
    });

    it("deletes its files with it", async () => {
      const data = await read();
      await store.save("pages", { id: "home", data: { ...data, parts: data.parts.slice(0, 2) } });
      assert.deepEqual(documents(), ["parts.k7f3a9.text.mdoc"]);
    });
  });

  it("follows the new ID of an entry that a block links to", async () => {
    await store.save("pages", { id: "about", data: { ...(await read("about")), id: "about-us" }, updateLinks: true });
    assert.equal((stored()["footer"] as Page).parts[0]!["page"], "about-us");
  });
});

it("the System page counts the fields of a block, and names its links", () => {
  const paths = schemaStats(site).relations.map((relation) => relation.path);
  assert.deepEqual(paths, ["parts[].teaser.page", "footer.parts[].teaser.page"]);
});
