/** What changed between two versions of a document, for every editor. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { block, blocks, collection, compareDocuments, defineSite, firstFree, id, object, repeater, text, uploadName, wantedId, type NameOfRow } from "../src/internal.js";

const site = defineSite({
  blocks: { quote: block({ label: "Quote", fields: { words: text() } }) },
  collections: {
    pages: collection({
      label: "Pages",
      fields: {
        title: text({ required: true }),
        id: id({ from: "title" }),
        seo: object({ label: "SEO", fields: { metaTitle: text() } }),
        prices: repeater({ label: "Prices", fields: { name: text(), price: text() } }),
        parts: blocks({ label: "Parts", blocks: ["quote"] }),
      },
    }),
  },
});
const pages = site.collections["pages"]!;
const nameOf: NameOfRow = (_field, row, index) => String(row["name"] ?? row["words"] ?? index + 1);
const changes = (before: Record<string, unknown> | null, after: Record<string, unknown> | null) =>
  compareDocuments(pages.fields, before, after, nameOf).map((one) => `${one.kind} ${one.label.join(" › ")}`);

const prices = [{ name: "Cut", price: "40" }, { name: "Wash", price: "10" }, { name: "Dry", price: "5" }];
const quote = (key: string, words: string) => ({ _key: key, _block: "quote", words });

describe("compareDocuments", () => {
  it("gives each value that changed, with the labels on the way to it", () => {
    assert.deepEqual(changes({ title: "A", seo: { metaTitle: "x" } }, { title: "A", seo: { metaTitle: "y" } }), ["value SEO › Meta title"]);
    assert.deepEqual(changes({ title: "A", seo: null }, { title: "A" }), []);
    assert.deepEqual(changes(null, { title: "A" }), ["value Title"]);
  });

  it("does not count the rows after a row that is new or gone", () => {
    assert.deepEqual(changes({ prices }, { prices: prices.slice(1) }), ["value Prices › Cut › Name", "value Prices › Cut › Price"]);
    assert.deepEqual(changes({ prices }, { prices: prices.toSpliced(1, 0, { name: "Beard", price: "20" }) }), ["value Prices › Beard › Name", "value Prices › Beard › Price"]);
    assert.deepEqual(changes({ prices }, { prices: prices.with(1, { name: "Wash", price: "12" }) }), ["value Prices › Wash › Price"]);
  });

  it("follows a block by its key", () => {
    const parts = [quote("a", "One"), quote("b", "Two")];
    assert.deepEqual(changes({ parts }, { parts: parts.toReversed() }), ["order Parts"]);
    assert.deepEqual(changes({ parts }, { parts: parts.slice(1) }), ["blocks Parts", "value Parts › One › Words"]);
    assert.deepEqual(changes({ parts }, { parts: [quote("a", "One"), quote("b", "Three")] }), ["value Parts › Three › Words"]);
    const unknown = (size: number) => ({ parts: [{ _key: "a", _block: "gone", size }] });
    assert.deepEqual(changes(unknown(1), unknown(2)), ["item Parts › 1"]);
  });
});

describe("names of new entries and files", () => {
  it("takes the ID field, else the title", () => {
    assert.equal(wantedId(pages, { title: "Über uns", id: null }), "ueber-uns");
    assert.equal(wantedId(pages, { title: "Über uns", id: "about" }), "about");
    assert.equal(wantedId(pages, { title: "  " }), "");
  });

  it("makes a name that is safe in an address", () => {
    assert.equal(uploadName("Façade Süd.JPG"), "facade-sued");
    assert.equal(uploadName("…"), "upload");
  });

  it("counts up to the first free name", async () => {
    const taken = ["a.jpg", "a-2.jpg"];
    assert.equal(await firstFree((suffix) => `a${suffix}.jpg`, (name) => taken.includes(name)), "a-3.jpg");
  });
});
