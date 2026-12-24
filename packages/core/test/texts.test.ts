import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { defineSite, collection, documentTexts, id, markdocProse, object, repeater, richText, text, textarea, url } from "../src/internal.js";

const words = (source: string) => markdocProse(source).split(/\s+/).filter(Boolean);

describe("markdocProse", () => {
  it("keeps the length and the place of each word", () => {
    const source = "## A **bold** word\n\nSee [the list](/media/a.pdf), and `code`.\n\n- one\n- [two](https://example.com/x)\n";
    const prose = markdocProse(source);
    assert.equal(prose.length, source.length);
    for (const word of ["bold", "word", "list", "one", "two"]) assert.equal(prose.indexOf(word), source.indexOf(word));
    assert.deepEqual(words(source), ["A", "bold", "word", "See", "the", "list", ",", "and", ".", "one", "two"]);
  });

  it("leaves out images, tags, code blocks and addresses", () => {
    const source = '![A huose](/media/x.jpg)\n\n{% figure src="a.jpg" /%}\n\n```js\nconst wrld = 1;\n```\n\n[x]: https://example.com\n\nEnd';
    assert.equal(markdocProse(source).length, source.length);
    assert.deepEqual(words(source), ["End"]);
  });

  it("leaves out the lines of a table, and keeps an underscore in a word", () => {
    assert.deepEqual(words("| Name | Age |\n| --- | --- |\n| Ann | 4 |\n\nsnake_case and _soft_"), ["Name", "Age", "Ann", "4", "snake_case", "and", "soft"]);
  });

  it("leaves out a code block that never ends", () => {
    assert.deepEqual(words("Start\n\n```\nwrld\nmore"), ["Start"]);
  });
});

describe("documentTexts", () => {
  const site = defineSite({
    locales: ["en", "de"],
    defaultLocale: "en",
    collections: {
      news: collection({
        label: "News",
        fields: {
          title: text({ localized: true }),
          id: id({ from: "title" }),
          link: url(),
          note: text({ hidden: true }),
          intro: textarea(),
          body: richText(),
          facts: repeater({ fields: { label: text() } }),
          seo: object({ fields: { description: textarea() } }),
        },
      }),
    },
  });

  it("gives each text with its path, and the locale of a localized field", () => {
    const texts = documentTexts(site.collections.news!.fields, {
      title: { en: "Hello", de: "Hallo" },
      id: "hello",
      link: "https://example.com",
      note: "hidden",
      intro: " ",
      body: "**Bold**",
      facts: [{ label: "One" }, { label: null }, { label: "Three" }],
      seo: { description: "About" },
    });
    assert.deepEqual(texts, [
      { path: "title.en", text: "Hello", locale: "en" },
      { path: "title.de", text: "Hallo", locale: "de" },
      { path: "body", text: "  Bold  " },
      { path: "facts.0.label", text: "One" },
      { path: "facts.2.label", text: "Three" },
      { path: "seo.description", text: "About" },
    ]);
  });

  it("leaves out all that is in a hidden field", () => {
    const hidden = defineSite({
      locales: ["en", "de"],
      defaultLocale: "en",
      collections: {
        news: collection({
          label: "News",
          fields: {
            id: id(),
            note: text({ localized: true, hidden: true }),
            seo: object({ hidden: true, fields: { title: text() } }),
            facts: repeater({ hidden: true, fields: { label: text() } }),
            shown: text(),
          },
        }),
      },
    });
    const data = { id: "a", note: { en: "x", de: "y" }, seo: { title: "x" }, facts: [{ label: "x" }], shown: "Yes" };
    assert.deepEqual(documentTexts(hidden.collections.news!.fields, data), [{ path: "shown", text: "Yes" }]);
  });
});
