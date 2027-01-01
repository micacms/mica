import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { block, defineSite, richText, singleton, text } from "../src/index.js";
import { READ_ONLY_TEXT_PARTS, markdocTargets, moveMarkdocTargets, readOnlyTextParts, type RichTextField } from "../src/internal.js";

const plain: RichTextField = { kind: "richText" };
const found = (source: string, field = plain) => readOnlyTextParts(field, source).map(({ text: words, values, line }) => [words, ...Object.values(values), line]);

describe("readOnlyTextParts", () => {
  it("finds nothing in a text that the editor can change", () => {
    assert.deepEqual(found('# Title\n\nA [link](/a "Title") and `{% code %}`.\n\n![A](/media/a.jpg "Title")\n\n```html\n<b>bold</b>\n```\n'), []);
    assert.deepEqual(found(""), []);
  });

  it("names each part once, with the line of the first one", () => {
    assert.deepEqual(found("One.\n\nA ![a](/media/a.jpg) b.\n\nB ![a](/media/a.jpg) b.\n\n{% note %}\nX\n{% /note %}\n\n| a |\n| :-- |\n| 1 |\n"), [
      ["an image inside a line of text", 3],
      ["a {% {name} %} tag", "note", 7],
      ["a table with aligned columns", 11],
    ]);
  });

  it("permits the blocks of the field, and names one with something that its form does not have", () => {
    const site = defineSite({
      collections: {},
      blocks: { quote: block({ label: "Quote", fields: { name: text() } }) },
      singletons: { home: singleton({ label: "Home", fields: { body: richText({ blocks: ["quote"] }) } }) },
    });
    const field = site.singletons["home"]!.fields["body"] as RichTextField;
    assert.deepEqual(found('{% quote name="A" /%}\n', field), []);
    assert.deepEqual(found("Hi.\n\n{% quote name=$who /%}\n", field), [["a {% {name} %} tag with something that its form has no field for", "quote", 3]]);
    assert.deepEqual(found('{% quote name="A" /%}\n'), [["a {% {name} %} tag", "quote", 1]]);
  });

  it("gives only texts of the list, which the editor translates", () => {
    for (const source of ["---\na: b\n---\n", "{% $x %}\n", "# A {% #b %}\n", "{% if %}\n"]) {
      for (const part of readOnlyTextParts(plain, source)) assert.ok(READ_ONLY_TEXT_PARTS.includes(part.text));
    }
  });
});

describe("a link or an image with a title", () => {
  it("has its target found and moved, and keeps the title", () => {
    const source = '[List](/media/list.pdf "The list") and\n\n![A](/media/a.jpg "A (b)")\n';
    assert.deepEqual(markdocTargets(source), ["/media/list.pdf", "/media/a.jpg"]);
    assert.equal(moveMarkdocTargets(source, new Map([["/media/a.jpg", "/media/b.jpg"]])), source.replace("a.jpg", "b.jpg"));
  });
});
