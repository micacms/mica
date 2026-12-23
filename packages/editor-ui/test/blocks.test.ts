/** A `blocks()` field in the editor: labels, languages and the comparison. The example is the format fixture `blocks` of `@micacms/core`. */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { readManifest, type BlocksField } from "@micacms/core/internal";

import { withRowKeys } from "../src/composables/useDocumentEditor.js";
import { blockLabel } from "../src/lib/blocks.js";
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

describe("the comparison of blocks", () => {
  const rows = (after: Page) => compareRows(fields, home(), after).map(({ label, before, after }) => [label.join(" › "), before, after]);

  it("shows a changed value under the name of its block, also when the block moved", () => {
    const after = home();
    after.parts[1]!["name"] = "Anna Meier";
    assert.deepEqual(rows(after), [["Page parts › Quote › Name", "Anna Vogt", "Anna Meier"]]);
    after.parts.reverse();
    assert.deepEqual(rows(after), [
      ["Page parts", "Image with text, Quote", "Quote, Image with text"],
      ["Page parts › Quote › Name", "Anna Vogt", "Anna Meier"],
    ]);
  });

  it("shows a new block and a removed one", () => {
    const after = home();
    after.parts = [after.parts[0]!, { _key: "knew", _block: "teaser", page: "about" }];
    assert.deepEqual(rows(after), [
      ["Page parts", "Image with text, Quote", "Image with text, Teaser"],
      ["Page parts › Teaser › Page", "Empty", "about"],
      ["Page parts › Quote › Name", "Anna Vogt", "Empty"],
    ]);
  });
});

it("a save gives the form the keys of new blocks", () => {
  const saved = home();
  const local = { ...saved, parts: saved.parts.map(({ _key, ...part }) => part) };
  assert.deepEqual((withRowKeys(fields, local, saved) as Page).parts.map((part) => part["_key"]), ["kintro", "k7f3a9"]);
});
