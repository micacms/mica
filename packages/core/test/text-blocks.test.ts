/** Blocks in rich text: the option of the field, the tag, and what reads the values in it. The example is the format fixture `text-blocks`. */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import fc from "fast-check";

import {
  block,
  blocks,
  boolean,
  collection,
  createManifest,
  defineSite,
  documentLinks,
  documentTexts,
  id,
  mapTextBlocks,
  otherTags,
  media,
  number,
  object,
  readManifest,
  readTextBlocks,
  relation,
  relinkReferences,
  repeater,
  richText,
  select,
  text,
  textarea,
  validateFields,
  withEmptyValues,
  writeTextBlock,
  type AnyField,
  type Block,
  type FieldMap,
  type RichTextField,
} from "../src/internal.js";

const quote = block({ label: "Quote", fields: { text: textarea({ required: true, maxLength: 60 }), name: text({ localized: true, label: "Who", required: true }) } });
const callout = block({ label: "Callout", fields: { tone: select({ options: [{ label: "Info", value: "info" }] }), text: richText() } });
const gallery = block({
  label: "Gallery",
  fields: {
    images: media({ multiple: true, accept: "image", alt: "required" }),
    person: relation({ collection: "pages" }),
    wide: boolean(),
    columns: number(),
    link: object({ fields: { href: text(), label: text() } }),
    rows: repeater({ fields: { day: text(), note: text() } }),
  },
});

function siteWith(fields: FieldMap, defs: Record<string, Block> = { quote, callout, gallery }) {
  return defineSite({ locales: ["en", "de"], collections: { pages: collection({ label: "Pages", fields: { title: text(), id: id(), ...fields } }) }, blocks: defs });
}
const site = siteWith({ body: richText({ blocks: ["quote", "callout", "gallery"] }), intro: richText({ localized: true, blocks: ["quote"] }) });
const { fields } = site.collections["pages"]!;
const body = fields["body"] as RichTextField;
const issues = (value: string, options = {}) => {
  const result = validateFields({ body }, { body: value }, options);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};

describe("a rich text that permits blocks", () => {
  it("has their definitions in memory, with one value for a localized field", () => {
    const name = body.definitions!["quote"]!.fields["name"] as AnyField;
    assert.deepEqual([name.kind, name.label, name.required, name.localized], ["text", "Who", true, undefined]);
    // The block itself keeps its languages, for a `blocks()` field.
    assert.equal(site.blocks!["quote"]!.fields["name"]!.kind, "object");
  });

  it("comes back from the manifest, which has only the names", () => {
    const manifest = createManifest(site, "test");
    assert.deepEqual(manifest.collections["pages"]!.fields["body"], { kind: "richText", blocks: ["quote", "callout", "gallery"] });
    const read = readManifest(JSON.parse(JSON.stringify(manifest)));
    assert.equal(read.readOnly.size, 0);
    assert.deepEqual(read.site.collections["pages"]!.fields, fields);
  });

  it("is read-only when a block has an unknown part", () => {
    const manifest = JSON.parse(JSON.stringify(createManifest(site, "test")));
    manifest.blocks.quote.fields.text.kind = "hologram";
    assert.match(readManifest(manifest).readOnly.get("collections.pages") ?? "", /"body\.quote\.text" \(hologram\)/);
  });

  for (const [name, extra, defs, message] of [
    ["an unknown block", { more: richText({ blocks: ["video"] }) }, {}, /"collections\.pages\.more" permits the unknown block "video"/],
    ["no block", { more: richText({ blocks: [] }) }, {}, /"collections\.pages\.more" must name one block or more/],
    ["a rich text in a repeater", { rows: repeater({ fields: { more: richText({ blocks: ["quote"] }) } }) }, {}, /"collections\.pages\.rows\.more" is in a block or in a repeater/],
    ["a block in a block", {}, { box: block({ label: "Box", fields: { more: richText({ blocks: ["quote"] }) } }) }, /"blocks\.box\.more" is in a block or in a repeater/],
    ["two rich texts in a block", { more: richText({ blocks: ["box"] }) }, { box: block({ label: "Box", fields: { a: richText(), b: richText() } }) }, /cannot permit the block "box": it has two rich-text fields/],
    ["a rich text in a list of a block", { more: richText({ blocks: ["box"] }) }, { box: block({ label: "Box", fields: { rows: repeater({ fields: { a: richText() } }) } }) }, /cannot permit the block "box": it has rich text in an object or in a repeater/],
    ["a field named as a value", { more: richText({ blocks: ["box"] }) }, { box: block({ label: "Box", fields: { true: text() } }) }, /cannot permit the block "box": it has a field with the name "true"/],
    ["a field whose name starts as a value", { more: richText({ blocks: ["box"] }) }, { box: block({ label: "Box", fields: { nullable: text() } }) }, /cannot permit the block "box": it has a field with the name "nullable"/],
  ] as Array<[string, FieldMap, Record<string, Block>, RegExp]>) {
    it(`cannot have ${name}`, () => assert.throws(() => siteWith(extra, { quote, callout, gallery, ...defs }), message));
  }

  it("does not limit a block of a `blocks()` field", () => {
    assert.doesNotThrow(() => siteWith({ parts: blocks({ blocks: ["box"] }) }, { box: block({ label: "Box", fields: { a: richText(), b: richText() } }) }));
  });
});

describe("a tag in rich text", () => {
  it("gives the values of the block, with the text between its tags", () => {
    const { blocks: found, problems } = readTextBlocks(body, 'Before\n\n{% callout tone="info" %}\nSome **bold** text.\n\n- a\n{% /callout %}\n{% quote text="A" /%}\n\nAfter');
    assert.deepEqual(problems, []);
    assert.deepEqual(found.map(({ name, values }) => ({ name, values })), [
      { name: "callout", values: { tone: "info", text: "Some **bold** text.\n\n- a" } },
      { name: "quote", values: { text: "A" } },
    ]);
    assert.equal(found[1]!.source, '{% quote text="A" /%}');
  });

  for (const [name, tag, problem] of [
    ["a text without a field", '{% gallery person="anna" %}\nImportant\n{% /gallery %}', /has text between its tags, but no field/],
    ["its text as an attribute", '{% callout text="a" %}\nImportant\n{% /callout %}', /has "text" as an attribute/],
    ["a variable", '{% gallery person="anna" extra=$x /%}', /has a variable or a function/],
    ["a function in a list", '{% gallery person="anna" extra=[f("a")] /%}', /has a variable or a function/],
    ["the same attribute twice", '{% gallery person="anna" columns=1 columns=2 /%}', /cannot read/],
  ] as const) {
    it(`stays as it is when it has ${name}`, () => {
      assert.match(readTextBlocks(body, tag).problems.join(), problem);
      assert.equal(mapTextBlocks(body, tag, () => ({})), tag);
      assert.equal(relinkReferences({ body }, { body: tag }, "pages", "anna", "ben"), null);
    });
  }

  it("keeps the line ends of the text", () => {
    const relink = (value: string) => relinkReferences({ body }, { body: value }, "pages", "anna", "ben")!["body"];
    for (const text of [
      'A\r\n\r\n{% gallery\r\n   person="anna"\r\n   wide=true /%}\r\n\r\nB\r\n',
      'Hello\rworld\n\n{% gallery person="anna" /%}\n\nLast\r',
      '{% gallery person="anna" /%}',
    ]) assert.equal(relink(text), text.replace("anna", "ben"));
  });

  it("keeps the indentation of the text between its tags", () => {
    const source = "{% callout %}\n  - one\n  - two\n{% /callout %}";
    assert.equal(readTextBlocks(body, source).blocks[0]!.values["text"], "  - one\n  - two");
    assert.equal(mapTextBlocks(body, source, ({ values }) => values), source);
    assert.equal(readTextBlocks(body, "{% callout %}\n\n  \n{% /callout %}").blocks[0]!.values["text"], undefined);
  });

  it("is a problem, not a crash, when it is too deep to read", () => {
    assert.match(readTextBlocks(body, `{% gallery old=${"[".repeat(9000)}${"]".repeat(9000)} /%}`).problems.join(), /cannot read/);
  });

  it("is written with one value on each line, in model order and without empty values", () => {
    const write = (name: string, values: Record<string, unknown>) => writeTextBlock(name, body.definitions![name]!.fields, values);
    assert.equal(write("quote", { name: "Anna", text: 'Says "yes"\nand %} no' }), '{% quote\n   text="Says \\"yes\\"\\nand %} no"\n   name="Anna" /%}');
    assert.equal(write("callout", { tone: "info", text: "\nHi\n" }), '{% callout tone="info" %}\nHi\n{% /callout %}');
    assert.equal(write("callout", { tone: null, text: "" }), "{% callout /%}");
    assert.equal(
      write("gallery", { images: [{ alt: null, path: "media/a.jpg" }], wide: false, link: { href: "/x", label: null }, rows: [{ day: "Mo", note: "" }], old: 1 }),
      '{% gallery\n   images=[{path: "media/a.jpg", alt: null}]\n   link={href: "/x"}\n   rows=[{day: "Mo"}]\n   old=1 /%}',
    );
  });

  it("gives back each value that it was written with", () => {
    const words = fc.string({ unit: fc.constantFrom('"', "\\", "\n", "\t", "%}", "{%", "/%}", "$a", "`", "ü", "😀", " ", "n", "u0041", "&", "<b>", "{", "]") });
    const line = fc.option(words, { nil: null });
    const values = fc.record({
      images: fc.array(fc.record({ path: fc.constantFrom("media/a.jpg", "media/100%.jpg", "/shared/ü b.png"), alt: line })),
      person: line,
      wide: fc.boolean(),
      columns: fc.option(fc.double({ noNaN: true, noDefaultInfinity: true, min: -1e9, max: 1e24 }).filter((n) => n === 0 || Math.abs(n) > 1e-4), { nil: null }),
      link: fc.record({ href: line, label: line }),
      rows: fc.array(fc.record({ day: line, note: line })),
    });
    const { fields: own } = body.definitions!["gallery"]!;
    // An empty text is no value.
    const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value, (_key, one: unknown) => (one === "" ? null : one)));
    fc.assert(
      fc.property(values, (before) => {
        const source = `Text\n\n${writeTextBlock("gallery", own, before)}\n\nMore`;
        const { blocks: found, problems } = readTextBlocks(body, source);
        assert.deepEqual(problems, []);
        const after = withEmptyValues(own, found[0]!.values);
        // The alt text of a file is written as it is, also an empty one.
        assert.deepEqual(plain(after), plain(before));
        assert.equal(mapTextBlocks(body, source, ({ values: same }) => same), source);
      }),
      { numRuns: 300 },
    );
  });

  it("is code in a code block, and no permitted block with another name", () => {
    const { blocks: found, problems } = readTextBlocks(body, '```\n{% quote /%}\n```\n\n`{% quote /%}`\n\n{% video src="a" /%}');
    assert.deepEqual([found, problems], [[], []]);
  });

  for (const [name, value, message] of [
    ["in a line of text", 'One {% quote text="a" name="b" /%} two', /block "quote" must be on lines of its own/],
    ["in a list", '- one\n\n  {% quote text="a" name="b" /%}', /block "quote" must be on lines of its own/],
    ["in another tag", '{% callout %}\n{% quote text="a" name="b" /%}\n{% /callout %}', /block "quote" must be on lines of its own/],
    ["without its end", '{% callout %}\nText', /Line 1 has a tag that Mica cannot read: Node 'callout' is missing closing/],
    ["with a mistake", "Text\n\n{% quote text= /%}", /Line 3 has a tag that Mica cannot read/],
    ["with a value two times", '{% quote text="a" text="b" name="c" /%}', /Attribute 'text' already set/],
    ["with its rich text as a value", '{% callout text="a" /%}', /has "text" as an attribute/],
    ["with text that has no field", '{% quote text="a" name="b" %}\nMore\n{% /quote %}', /has text between its tags, but no field for it/],
  ] as Array<[string, string, RegExp]>) {
    it(`${name} is refused by Publish, and kept in a draft`, () => {
      assert.match(issues(value)[0] ?? "", message);
      assert.deepEqual(issues(value, { enforceRequired: false }), []);
    });
  }
});

describe("the values in a rich text", () => {
  it("are checked at their place, by the rules of the fields", () => {
    const value = 'Text\n\n{% callout tone="loud" /%}\n\n{% quote text="a" /%}\n\n{% gallery images=[{path: "../../x.jpg", alt: "x"}] /%}';
    assert.deepEqual(issues(value), [
      "body.0.tone: tone must be one of: info.",
      "body.1.name: Who is required.",
      'body.2.images.0.path: images must be a file in the media library, such as "/media/house.jpg".',
    ]);
    assert.deepEqual(issues('{% quote text="a" /%}', { enforceRequired: false }), []);
    assert.deepEqual(issues('{% gallery images=[{path: "/media/a.jpg", alt: "x"}, {path: "/media/x/b.jpg", alt: "y"}] /%}'), []);
  });

  const linked = 'See [the list](/media/list.pdf).\n\n{% gallery\n   images=[{path: "/media/a.jpg", alt: "x"}, {path: "/media/x/b.jpg", alt: "y"}]\n   person="anna" /%}\n\n{% callout %}\n![c](/media/c.jpg)\n{% /callout %}\n';

  it("have links, with the path of each file", () => {
    assert.deepEqual(documentLinks({ body }, { body: linked }), [
      { kind: "link", field: "body", target: "/media/list.pdf", path: "media/list.pdf" },
      { kind: "media", field: "body.0.images.0", path: "media/a.jpg", alt: "x" },
      { kind: "media", field: "body.0.images.1", path: "media/x/b.jpg", alt: "y" },
      { kind: "relation", field: "body.0.person", collection: "pages", id: "anna" },
      { kind: "image", field: "body.1.text", target: "/media/c.jpg", path: "media/c.jpg", alt: "c" },
    ]);
  });

  it("follow a new ID, and the rest of the text stays as it is", () => {
    assert.deepEqual(relinkReferences({ body }, { body: linked }, "pages", "anna", "anna-vogt"), { body: linked.replace('"anna"', '"anna-vogt"') });
    assert.equal(relinkReferences({ body }, { body: linked }, "pages", "bea", "b"), null);
  });

  it("are texts of their own for a plugin, in the language of the rich text", () => {
    const value = 'Hello\n\n{% quote text="Bonjour" name="Anna" /%}\n\nBye';
    const texts = documentTexts({ intro: fields["intro"]! }, { intro: { en: null, de: value } });
    assert.deepEqual(texts.map(({ path, locale }) => [path, locale]), [["intro.de", "de"], ["intro.de.0.text", "de"], ["intro.de.0.name", "de"]]);
    assert.equal(texts[0]!.text.length, value.length);
    assert.equal(texts[0]!.text.indexOf("Bye"), value.indexOf("Bye"));
    assert.ok(!texts[0]!.text.includes("Bonjour"));
  });
});

it("the fixture has the blocks of its text", () => {
  const folder = join(import.meta.dirname, "fixtures/format/text-blocks");
  const model = readManifest(JSON.parse(readFileSync(join(folder, "model.json"), "utf8"))).site;
  const field = model.collections["posts"]!.fields["body"] as RichTextField;
  const source = readFileSync(join(folder, "content/posts/hello/body.mdoc"), "utf8");
  assert.deepEqual(readTextBlocks(field, source).blocks.map(({ name }) => name), ["quote", "callout"]);
  assert.equal(mapTextBlocks(field, source, ({ values }) => values), source);
});

describe("the other tags of a rich text", () => {
  const { definitions } = defineSite({
    collections: { posts: collection({ label: "Posts", fields: { title: text(), id: id({ from: "title" }), body: richText({ blocks: ["quote"] }) } }) },
    blocks: { quote: block({ label: "Quote", fields: { text: text() } }) },
  }).collections.posts.fields.body;
  const field = { kind: "richText", definitions } as const;

  it("names each tag once that is no permitted block, at any depth", () => {
    assert.deepEqual(otherTags(field, '{% quote text="A" /%}\n\n{% note %}\n- One {% badge /%}\n{% /note %}\n\n{% note /%}\n'), ["note", "badge"]);
  });

  it("leaves out code, and the tags that Markdoc has itself", () => {
    assert.deepEqual(otherTags(field, "```\n{% note /%}\n```\n\n{% if true %}\nHi\n{% /if %}\n"), []);
    assert.deepEqual(otherTags(field, "No tag here."), []);
  });
});
