/** Blocks in a rich text in the editor. The example is the format fixture `text-blocks` of `@micacms/core`. */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { EditorState, NodeSelection, TextSelection } from "@tiptap/pm/state";

import { block, collection, defineSite, id, readManifest, relation, richText, text, type RichTextField } from "@micacms/core/internal";

import { fieldLabel } from "../src/lib/field-labels.js";
import { TEXT_BLOCK, toMarkdoc, type ProseMirrorNode } from "../src/lib/markdoc.js";
import { linkKey, relationLinks } from "../src/lib/preview-relations.js";
import { loadRichText, richTextSchema } from "../src/lib/rich-text-extensions.js";
import { copyTextBlock, cursorAfterImage, insertTextBlock, moveTextBlock, removeTextBlock, textBlockPlace } from "../src/lib/text-blocks.js";

const FIXTURE = join(import.meta.dirname, "../../core/test/fixtures/format/text-blocks");
const { site } = readManifest(JSON.parse(readFileSync(join(FIXTURE, "model.json"), "utf8")));
const { fields } = site.collections["posts"]!;
const body = fields["body"] as RichTextField;
const TEXT = readFileSync(join(FIXTURE, "content/posts/hello/body.mdoc"), "utf8");

const loaded = (source: string) => loadRichText(source, body).doc!;
const state = (source: string) => EditorState.create({ doc: richTextSchema.nodeFromJSON(loaded(source)) });
const written = (next: EditorState) => toMarkdoc(next.doc.toJSON() as ProseMirrorNode, body);

describe("a text with blocks", () => {
  it("loads each block as a node with its values, and writes the same file", () => {
    const doc = loaded(TEXT);
    assert.deepEqual(doc.content!.map((node) => [node.type, node.attrs?.["name"]]), [["paragraph", undefined], [TEXT_BLOCK, "quote"], [TEXT_BLOCK, "callout"]]);
    assert.equal(toMarkdoc(doc, body), TEXT);
  });

  it("keeps a tag that nobody changed as it is written", () => {
    const source = '{% quote text="A"   name="B" /%}\n';
    const doc = loaded(source);
    assert.equal(toMarkdoc(doc, body), source);
    doc.content![0]!.attrs!["source"] = null;
    assert.equal(toMarkdoc(doc, body), '{% quote\n   text="A"\n   name="B" /%}\n');
  });

  for (const [name, source, reason] of [
    ["another tag", '{% video src="a" /%}', /a \{% video %\} tag/],
    ["a block in a list", '- {% quote text="A" /%}', /a \{% quote %\} tag/],
    ["a block with a variable", "{% quote text=$name /%}", /a \{% quote %\} tag with something that its form has no field for/],
    ["a block that Markdoc cannot read", '{% quote text="A" text="B" /%}', /with something that its form has no field for/],
  ] as const) {
    it(`is read-only with ${name}`, () => assert.match(loadRichText(source, body).readOnly ?? "", reason));
  }

  it("is read-only when the field permits no blocks", () => {
    assert.match(loadRichText(TEXT).readOnly ?? "", /a \{% quote %\} tag.* and a \{% callout %\} tag/);
  });

  it("can have a block with a text that only its own form shows read-only", () => {
    const source = "{% callout %}\n{% video /%}\n{% /callout %}\n";
    assert.equal(loadRichText(source, body).readOnly, null);
    assert.equal(toMarkdoc(loaded(source), body), source);
  });

  it("has a block only at the top level", () => {
    const quote = { type: TEXT_BLOCK, attrs: { name: "quote", values: {} } };
    assert.throws(() => richTextSchema.nodeFromJSON({ type: "doc", content: [{ type: "blockquote", content: [quote] }] }).check());
    assert.doesNotThrow(() => richTextSchema.nodeFromJSON({ type: "doc", content: [quote] }).check());
  });
});

describe("a block in the text", () => {
  const SOURCE = 'One\n\n{% quote text="A" /%}\n\n- a\n- b\n\n{% quote text="B" /%}\n';
  const positions = (current: EditorState) => {
    const found: number[] = [];
    current.doc.forEach((node, offset) => void (node.type.name === TEXT_BLOCK && found.push(offset)));
    return found;
  };

  it("knows its place in the text and among the blocks", () => {
    const current = state(SOURCE);
    const [first, second] = positions(current);
    assert.deepEqual(textBlockPlace(current.doc, first!), { place: 1, index: 0, first: false, last: false });
    assert.deepEqual(textBlockPlace(current.doc, second!), { place: 3, index: 1, first: false, last: true });
  });

  it("is last before the empty paragraph that the editor keeps", () => {
    const current = state('{% quote text="A" /%}');
    const doc = current.tr.insert(current.doc.content.size, richTextSchema.nodes["paragraph"]!.create()).doc;
    assert.deepEqual(textBlockPlace(doc, 0), { place: 0, index: 0, first: true, last: true });
  });

  it("moves one step over what is beside it", () => {
    const current = state(SOURCE);
    const [first, second] = positions(current);
    assert.equal(written(current.apply(moveTextBlock(current, first!, 1)!)), 'One\n\n- a\n- b\n\n{% quote text="A" /%}\n\n{% quote text="B" /%}\n');
    assert.equal(written(current.apply(moveTextBlock(current, first!, -1)!)), '{% quote text="A" /%}\n\nOne\n\n- a\n- b\n\n{% quote text="B" /%}\n');
    assert.equal(moveTextBlock(current, second!, 1), null);
  });

  it("comes after the paragraph or the list with the cursor, or in the place of an empty paragraph", () => {
    const add = (current: EditorState) => {
      const { transaction, position } = insertTextBlock(current, { name: "quote", values: { text: "New" } });
      const next = current.apply(transaction);
      assert.equal(next.doc.nodeAt(position)?.attrs["values"].text, "New");
      return written(next);
    };
    const at = (source: string, position: number) => {
      const current = state(source);
      return current.apply(current.tr.setSelection(TextSelection.near(current.doc.resolve(position))));
    };
    assert.equal(add(at("One\n\nTwo\n", 2)), 'One\n\n{% quote text="New" /%}\n\nTwo\n');
    assert.equal(add(at("- a\n- b\n\nTwo\n", 4)), '- a\n- b\n\n{% quote text="New" /%}\n\nTwo\n');
    assert.equal(add(state("")), '{% quote text="New" /%}\n');
    const selected = state('{% quote text="A" /%}\n\nTwo\n');
    assert.equal(add(selected.apply(selected.tr.setSelection(NodeSelection.create(selected.doc, 0)))), '{% quote text="A" /%}\n\n{% quote text="New" /%}\n\nTwo\n');
  });

  it("is copied and removed without a change to what is beside it", () => {
    const two = state('{% quote text="A" /%}\n\n{% quote text="B" /%}\n\n- a\n- b\n');
    assert.equal(written(two.apply(copyTextBlock(two, 1))), '{% quote text="A" /%}\n\n{% quote text="B" /%}\n\n{% quote text="B" /%}\n\n- a\n- b\n');
    const one = two.apply(removeTextBlock(two, 0));
    assert.equal(written(one), '{% quote text="B" /%}\n\n- a\n- b\n');
    // The next key goes into the text, and does not replace the next block.
    assert.equal(one.selection.$from.parent.textContent, "a");
  });

  it("has labels for its fields, for the list of problems", () => {
    assert.equal(fieldLabel(fields, "body.0.name"), "Name");
  });
});

describe("the live preview of a text with blocks", () => {
  it("finds an entry that a block links to", () => {
    const model = defineSite({
      collections: {
        team: collection({ label: "Team", fields: { name: text(), id: id() } }),
        pages: collection({ label: "Pages", fields: { title: text(), id: id(), body: richText({ blocks: ["person"] }) } }),
      },
      blocks: { person: block({ label: "Person", fields: { who: relation({ collection: "team", label: "Who" }) } }) },
    });
    const links = relationLinks(model.collections.pages.fields, { body: 'Hi\n\n{% person who="anna" /%}' });
    assert.deepEqual(links.get(linkKey("team", "anna")), { path: "body.0.who", label: "Who" });
  });
});

describe("the cursor after a new image", () => {
  /** The text with its image selected, as after "Add the image". */
  const withImage = (source: string) => {
    const before = state(source);
    let position = -1;
    before.doc.descendants((node, at) => void (node.type.name === "image" && (position = at)));
    return before.apply(before.tr.setSelection(NodeSelection.create(before.doc, position)));
  };
  const typed = (source: string) => {
    const before = withImage(source);
    const { tr } = before;
    cursorAfterImage(tr);
    return written(before.apply(tr.insertText("After")));
  };
  const IMAGE = "![A plan](/media/plan.png)";

  it("is in a paragraph of its own, so that typing keeps the image and the text below it", () => {
    assert.equal(typed(`Before\n\n${IMAGE}\n`), `Before\n\n${IMAGE}\n\nAfter\n`);
    assert.equal(typed(`${IMAGE}\n\n## Below\n`), `${IMAGE}\n\nAfter\n\n## Below\n`);
    assert.equal(typed(`> ${IMAGE}\n`), `> ${IMAGE}\n>\n> After\n`);
  });

  it("writes nothing for a paragraph that stays empty", () => {
    const before = withImage(`${IMAGE}\n\nBelow\n`);
    const { tr } = before;
    cursorAfterImage(tr);
    assert.equal(written(before.apply(tr)), `${IMAGE}\n\nBelow\n`);
  });
});
