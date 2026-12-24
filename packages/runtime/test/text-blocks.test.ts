/** Blocks in rich text on real files: the values are checked, and a relation in a tag follows a new ID. */

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";

import { block, collection, defineSite, id, media, relation, richText, text } from "@micacms/core/internal";

import { contentFiles, createContentStore, type ContentStore } from "../src/index.js";
import { schemaStats } from "../src/lib/schema-stats.js";

const site = defineSite({
  collections: {
    team: collection({ label: "Team", fields: { name: text(), id: id({ from: "name" }) } }),
    pages: collection({ label: "Pages", fields: { title: text(), id: id({ from: "title" }), body: richText({ blocks: ["person"] }), notes: richText() } }),
  },
  blocks: { person: block({ label: "Person", fields: { who: relation({ collection: "team" }), photo: media(), text: richText() } }) },
});
const BODY = 'Our *team*:\n\n{% person\n   who="anna"\n   photo={path: "/media/pages/home/a.jpg"} %}\nHello\n{% /person %}\n\n* A list with a star.\n';

let root = "";
let store: ContentStore;
const write = (path: string, contents: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), contents);
};
const body = (id = "home") => readFileSync(join(root, "pages", id, "body.mdoc"), "utf8");

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "mica-text-blocks-"));
  write("team/anna/index.json", '{ "name": "Anna", "id": "anna" }');
  write("pages/home/index.json", '{ "title": "Home", "id": "home" }');
  write("media/pages/home/a.jpg", "jpeg");
  write("pages/home/body.mdoc", BODY);
  write("pages/home/notes.mdoc", "Not   changed\n\n\n");
  store = createContentStore(site, contentFiles({ root }));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("blocks in rich text", () => {
  it("follow the new ID of an entry that they link to, and the rest of the files stays", async () => {
    const { relinked } = await store.save("team", { id: "anna", data: { name: "Anna", id: "anna-vogt" }, updateLinks: true });
    assert.equal(relinked, 1);
    assert.equal(body(), BODY.replace('"anna"', '"anna-vogt"'));
    assert.equal(readFileSync(join(root, "pages/home/notes.mdoc"), "utf8"), "Not   changed\n\n\n");
  });

  it("keep their paths when their own entry gets a new ID", async () => {
    const { data } = (await store.get("pages", "home"))!;
    await store.save("pages", { id: "home", data: { ...data, id: "start" } });
    assert.equal(body("start"), BODY);
    assert.equal(readFileSync(join(root, "media/pages/home/a.jpg"), "utf8"), "jpeg");
  });

  it("refuse a value of another type, also in a draft", async () => {
    const { data } = (await store.get("pages", "home"))!;
    await assert.rejects(store.save("pages", { id: "home", data: { ...data, body: "{% person who=5 /%}" } }));
    assert.equal(body(), BODY);
  });
});

it("the System page names the links of a block in rich text", () => {
  assert.deepEqual(schemaStats(site).relations.map((relation) => relation.path), ["body[].person.who"]);
});
