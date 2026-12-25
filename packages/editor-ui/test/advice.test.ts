import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import { block, blocks, collection, defineSite, id, markdocProse, object, repeater, richText, text } from "@micacms/core/internal";
import { EditorState } from "@tiptap/pm/state";

import type { Advice } from "../src/api.js";
import { adviceId, adviceKey, ignoreAdvice, ignoredAdvice, partsOf, placeOf, toCheck } from "../src/lib/advice.js";
import { wordsOf } from "../src/lib/advice-marks.js";
import { placeAround, placeLabel } from "../src/lib/field-labels.js";
import { loadRichText, richTextSchema } from "../src/lib/rich-text-extensions.js";

const advice = (quote: Advice["quote"], over: Partial<Advice> = {}): Advice => ({ plugin: "spell", path: "title", message: "Unknown word.", suggestions: ["the"], quote, add: null, ...over });

describe("advice in plain text", () => {
  it("finds the occurrence of the words, and nothing when they are gone", () => {
    assert.equal(placeOf("teh cat, teh dog", { text: "teh", occurrence: 1 }), 9);
    assert.equal(placeOf("the cat, teh dog", { text: "teh", occurrence: 1 }), -1);
    assert.equal(placeOf("the cat", { text: "teh", occurrence: 0 }), -1);
  });

  it("splits a text at the words of the advice, in the order of the text", () => {
    const second = advice({ text: "teh", occurrence: 1 });
    const first = advice({ text: "teh", occurrence: 0 });
    const gone = advice({ text: "dgo", occurrence: 0 });
    const inside = advice({ text: "eh", occurrence: 0 });
    const whole = advice(null);
    assert.deepEqual(partsOf("teh cat,\n teh", [second, gone, whole, inside, first]), [
      { text: "teh", item: first },
      { text: " cat,\n ", item: null },
      { text: "teh", item: second },
    ]);
    assert.deepEqual(partsOf("a cat", [first]), [{ text: "a cat", item: null }]);
    assert.deepEqual(partsOf("", [first]), []);
  });

  it("knows the same advice in a new answer", () => {
    const first = advice({ text: "teh", occurrence: 0 });
    assert.equal(adviceId(first), adviceId(advice({ text: "teh", occurrence: 0 }, { suggestions: [] })));
    assert.notEqual(adviceId(first), adviceId(advice({ text: "teh", occurrence: 1 })));
    assert.notEqual(adviceId(first), adviceId(advice(null)));
  });

  it("counts in words", () => {
    assert.equal(toCheck(1), "1 thing to check");
    assert.equal(toCheck(3), "3 things to check");
  });
});

describe("advice in rich text", () => {
  const source = "## teh title\n\nA **teh** word, `teh` code\\\nand teh [teh link](/teh).\n\n```\nteh\n```\n\n- teh item\n\n| teh | B |\n| --- | --- |\n| C | teh |\n";
  const doc = richTextSchema.nodeFromJSON(loadRichText(source).doc);
  const words = wordsOf(doc);

  it("finds each word that a plugin sees in the stored text", () => {
    const seen = markdocProse(source).split("teh").length - 1;
    assert.equal(seen, 7);
    for (let occurrence = 0; occurrence < seen; occurrence++) {
      const place = placeOf(words, { text: "teh", occurrence });
      assert.equal(doc.textBetween(place, place + 3), "teh", `occurrence ${occurrence}`);
    }
    assert.equal(placeOf(words, { text: "teh", occurrence: seen }), -1);
  });

  it("keeps the marks of the words that a suggestion replaces", () => {
    const place = placeOf(words, { text: "teh", occurrence: 1 });
    const state = EditorState.create({ doc });
    const next = state.apply(state.tr.insertText("the", place, place + 3)).doc;
    assert.deepEqual(next.nodeAt(place)?.marks.map((mark) => mark.type.name), ["bold"]);
    assert.equal(next.nodeAt(place)?.text, "the");
  });
});

describe("ignored advice", () => {
  beforeEach(() => {
    const items = new Map<string, string>();
    const localStorage = { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => items.set(key, value), removeItem: (key: string) => items.delete(key) };
    Object.assign(globalThis, { window: { localStorage } });
  });

  it("names the document, the field and the words, not the occurrence", () => {
    const key = adviceKey("news/a", advice({ text: "teh", occurrence: 0 }));
    assert.equal(key, adviceKey("news/a", advice({ text: "teh", occurrence: 4 })));
    assert.notEqual(key, adviceKey("news/b", advice({ text: "teh", occurrence: 0 })));
    assert.notEqual(key, adviceKey("news/a", advice({ text: "teh", occurrence: 0 }, { path: "body" })));
  });

  it("keeps the newest 500 in the browser", () => {
    for (let index = 0; index < 502; index++) ignoreAdvice(`key ${index}`);
    ignoreAdvice("key 2");
    const kept = ignoredAdvice();
    assert.equal(kept.length, 500);
    assert.equal(kept[0], "key 3");
    assert.equal(kept.at(-1), "key 2");
  });

  it("reads a broken list as empty", () => {
    window.localStorage.setItem("mica:ignored-advice", "{");
    assert.deepEqual(ignoredAdvice(), []);
  });
});

describe("placeLabel", () => {
  it("names the language of a localized field", () => {
    const site = defineSite({
      locales: ["en", "de"],
      defaultLocale: "en",
      collections: { news: collection({ label: "News", fields: { title: text({ label: "Headline", localized: true }), id: id(), seo: object({ fields: { metaTitle: text() } }) } }) },
    });
    const { fields } = site.collections.news;
    assert.equal(placeLabel(fields, "title.de"), "Headline (DE)");
    assert.equal(placeLabel(fields, "seo.metaTitle"), "Meta title");
    assert.equal(placeLabel(fields, "gone"), "gone");
  });
});

describe("placeAround", () => {
  const site = defineSite({
    collections: {
      pages: collection({
        label: "Pages",
        fields: {
          title: text(),
          id: id(),
          intro: object({ label: "Introduction", fields: { title: text() } }),
          body: richText({ blocks: ["hint"] }),
          parts: blocks({ blocks: ["quote", "hint"] }),
          facts: repeater({ itemLabel: "name", fields: { name: text(), body: richText({}) } }),
        },
      }),
    },
    blocks: { quote: block({ label: "Quote", fields: { from: object({ label: "Source", fields: { name: text() } }) } }), hint: block({ label: "Hint", fields: { title: text(), text: richText() } }) },
  });
  const { fields } = site.collections.pages;
  const values = {
    title: "A",
    intro: { title: "A" },
    body: 'Hi\n\n{% hint title="B" %}\nText\n{% /hint %}\n',
    parts: [{ _block: "hint", text: "C" }, { _block: "quote", from: { name: "D" } }],
    facts: [{ name: "Height", body: "E" }],
  };
  const around = (path: string) => placeAround(fields, values, path);

  it("names the block around a field, in a list and in a text", () => {
    assert.deepEqual(around("body.0.text"), { block: "Hint", group: "Hint" });
    assert.deepEqual(around("parts.0.text"), { block: "Hint", group: "Hint" });
    assert.deepEqual(around("parts.1.from.name"), { block: "Quote", group: "Source" });
  });

  it("names the group or the row around a field", () => {
    assert.deepEqual(around("intro.title"), { block: null, group: "Introduction" });
    assert.deepEqual(around("facts.0.body"), { block: null, group: "Height" });
  });

  it("names nothing for a field of the page, and for a block that is gone", () => {
    for (const path of ["title", "body", "intro", "body.1.text", "parts.2.text", "gone.0.text"]) assert.deepEqual(around(path), { block: null, group: null }, path);
  });
});
