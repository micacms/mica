/** A `blocks()` field in the editor: labels, languages and the comparison. The example is the format fixture `blocks` of `@micacms/core`. */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { block, blocks, collection, defineSite, id, media, readManifest, relation, select, singleton, text, type BlocksField } from "@micacms/core/internal";

import { withRowKeys } from "../src/composables/useDocumentEditor.js";
import { blockCard, blockLabel, cardRelations } from "../src/lib/blocks.js";
import { compareRows } from "../src/lib/compare.js";
import { fieldLabel, fieldPaths, placeLabel } from "../src/lib/field-labels.js";
import { pathLocale } from "../src/lib/locales.js";

const FIXTURE = join(import.meta.dirname, "../../core/test/fixtures/format/blocks");
const { site } = readManifest(JSON.parse(readFileSync(join(FIXTURE, "model.json"), "utf8")));
const { fields } = site.collections["pages"]!;

type Page = Record<string, unknown> & { parts: Array<Record<string, any>> };
const home = () => JSON.parse(readFileSync(join(FIXTURE, "content/pages/home/index.json"), "utf8")) as Page;

describe("a path into a block", () => {
  it("has the label and the language of the field", () => {
    assert.equal(fieldLabel(fields, "parts.1.name"), "Name");
    assert.equal(placeLabel(fields, "parts.0.heading.en"), "Heading (EN)");
    assert.equal(pathLocale(fields, "parts.0.heading.en"), "en");
    assert.equal(pathLocale(fields, "parts.1.name"), null);
    assert.equal(fieldLabel(fields, "parts.1.other"), null);
    assert.ok(fieldPaths(fields).includes("footer.parts.page"));
  });

  it("names a block, also one that the field does not permit", () => {
    const field = fields["parts"] as BlocksField;
    assert.equal(blockLabel(field, { _block: "imageText" }), "Image with text");
    assert.equal(blockLabel(field, { _block: "video" }), "video");
  });
});

describe("the card of a block", () => {
  const options = [{ label: "Image left", value: "left" }];
  const model = defineSite({
    locales: ["en", "de"],
    collections: { team: collection({ label: "Team", fields: { name: text(), id: id() } }) },
    singletons: { home: singleton({ label: "Home", fields: { parts: blocks({ blocks: ["image", "person", "plain"] }) } }) },
    blocks: {
      image: block({
        label: "Image with text",
        titleField: "heading",
        summaryFields: ["layout", "note"],
        thumbnailField: "photo",
        fields: { heading: text({ localized: true }), layout: select({ options }), note: text(), photo: media({ accept: "image", localized: true }) },
      }),
      person: block({ label: "Person", titleField: "who", summaryFields: ["others"], fields: { who: relation({ collection: "team", localized: true }), others: relation({ collection: "team", multiple: true }) } }),
      plain: block({ label: "Divider", fields: { note: text() } }),
    },
  });
  const field = model.singletons.home.fields["parts"] as BlocksField;

  it("has the title, the name of the block with the summary, and the image", () => {
    const photo = { en: null, de: { path: "media/a.jpg" } };
    assert.deepEqual(blockCard(field, { _block: "image", heading: { en: "Our approach", de: null }, layout: "left", note: "Wide", photo }), {
      title: "Our approach",
      summary: "Image with text · Image left, Wide",
      thumbnail: "media/a.jpg",
    });
  });

  it("has the name of the block as its title without a value, without a title field and without a definition", () => {
    assert.deepEqual(blockCard(field, { _block: "image", heading: { en: null, de: null }, layout: "left" }), { title: "Image with text", summary: "Image left", thumbnail: null });
    assert.deepEqual(blockCard(field, { _block: "plain", note: "x" }), { title: "Divider", summary: "", thumbnail: null });
    assert.deepEqual(blockCard(field, { _block: "video", clip: "x" }), { title: "video", summary: "", thumbnail: null });
  });

  it("names the entries of its relations by their titles, else by their IDs", () => {
    assert.deepEqual(cardRelations(field), ["team"]);
    const titleOf = (_target: string, id: string) => ({ anna: "Anna Vogt" })[id];
    assert.deepEqual(blockCard(field, { _block: "person", who: { en: null, de: "anna" }, others: ["anna", "bea"] }, titleOf), {
      title: "Anna Vogt",
      summary: "Person · Anna Vogt, bea",
      thumbnail: null,
    });
  });
});

describe("the comparison of blocks", () => {
  const rows = (after: Page) => compareRows(fields, home(), after).map(({ label, before, after }) => [label.join(" › "), before, after]);

  it("shows a changed value under the name of its block, also when the block moved", () => {
    const after = home();
    after.parts[1]!["name"] = "Anna Meier";
    assert.deepEqual(rows(after), [["Page parts › Quote › Name", "Anna Vogt", "Anna Meier"]]);
    after.parts.reverse();
    assert.deepEqual(rows(after), [
      ["Page parts › Order", "1. Image with text: Über uns\n2. Quote", "1. Quote\n2. Image with text: Über uns"],
      ["Page parts › Quote › Name", "Anna Vogt", "Anna Meier"],
    ]);
  });

  it("shows a new block and a removed one", () => {
    const after = home();
    after.parts = [after.parts[0]!, { _key: "knew", _block: "teaser", page: "about" }];
    assert.deepEqual(rows(after), [
      ["Page parts", "1. Image with text: Über uns\n2. Quote", "1. Image with text: Über uns\n2. Teaser"],
      ["Page parts › Teaser › Page", "Empty", "about"],
      ["Page parts › Quote › Name", "Anna Vogt", "Empty"],
    ]);
  });
});

describe("the comparison of blocks from a hand edit", () => {
  const rows = (before: unknown[], after: unknown[]) =>
    compareRows(fields, { ...home(), parts: before }, { ...home(), parts: after }).map(({ label, before, after }) => [label.join(" › "), before, after]);

  it("compares items without a key, or with the same key, by their place", () => {
    const quote = (name: string, key = {}) => ({ ...key, _block: "quote", name });
    assert.deepEqual(rows([quote("A"), quote("B")], [quote("A"), quote("C")]), [["Page parts › Quote › Name", "B", "C"]]);
    // The first save gives the keys.
    assert.deepEqual(rows([quote("A"), quote("B")], [quote("A", { _key: "kone" }), quote("C", { _key: "ktwo" })]), [["Page parts › Quote › Name", "B", "C"]]);
    const same = { _key: "ksame" };
    assert.deepEqual(rows([quote("A", same), quote("B", same)], [quote("A", same), quote("C", same)]), [["Page parts › Quote › Name", "B", "C"]]);
  });

  it("shows another block under the key of an old one", () => {
    assert.deepEqual(rows([{ _key: "kone", _block: "quote", name: "Anna" }], [{ _key: "kone", _block: "teaser", page: null }]), [
      ["Page parts", "1. Quote", "1. Teaser"],
      ["Page parts › Quote › Name", "Anna", "Empty"],
    ]);
  });

  it("shows a change in a block that the field does not permit, and an item that is no block", () => {
    const [row] = rows([{ _key: "kother", _block: "video", clip: "a" }], [{ _key: "kother", _block: "video", clip: "b" }]);
    assert.equal(row![0], "Page parts › video");
    assert.match(row![2]!, /"clip":"b"/);
    assert.deepEqual(rows([], [null]), [["Page parts", "Empty", "1. Unknown block"]]);
  });
});

it("a save gives the form the keys of new blocks", () => {
  const saved = home();
  const local = { ...saved, parts: saved.parts.map(({ _key, ...part }) => part) };
  assert.deepEqual((withRowKeys(fields, local, saved) as Page).parts.map((part) => part["_key"]), ["kintro", "k7f3a9"]);
});
