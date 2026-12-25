/** Blocks in rich text on the website: the example is the format fixture `text-blocks` of `@micacms/core`. */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import Markdoc, { type Config, type Node } from "@markdoc/markdoc";
import { memorySource, readManifest } from "@micacms/core/internal";
import { z } from "zod";

import { micaCollections, renderRichText, type LoaderContext, type RichTextSource } from "../src/index.js";
import { markFields } from "../src/preview/mark.js";
import { richTextParts } from "../src/richtext.js";

const { Tag } = Markdoc;
const FIXTURE = join(import.meta.dirname, "../../core/test/fixtures/format/text-blocks");
const { site } = readManifest(JSON.parse(readFileSync(join(FIXTURE, "model.json"), "utf8")));
const read = (path: string) => readFileSync(join(FIXTURE, "content", path), "utf8");
const TEXT = read("posts/hello/body.mdoc");

type Post = { body: string } & Required<RichTextSource>;

async function load(body = TEXT): Promise<Post> {
  const files = { "posts/hello/index.json": read("posts/hello/index.json"), "posts/hello/body.mdoc": body, "media/posts/hello/anna.jpg": "jpeg" };
  const posts = micaCollections(site, { source: memorySource(files) })["posts"]!;
  let found: Post | undefined;
  // Astro's `image()` gives metadata; here the path, so that the test sees where it points.
  const schema = posts.schema({ image: () => z.string() } as never) as z.ZodType;
  const log = () => undefined;
  await posts.loader.load({
    store: { clear: log, set: ({ data }: { data: Post }) => !!(found = data), keys: () => [] },
    logger: { info: log, warn: log, error: log, debug: log },
    meta: { get: () => undefined, set: log },
    parseData: ({ data }: { data: unknown }) => schema.parseAsync(data),
    generateDigest: () => "",
  } as unknown as LoaderContext);
  return found!;
}

describe("blocks in rich text on the website", () => {
  it("have the values of each field, with the image that Astro made", async () => {
    const { _mica } = await load();
    assert.deepEqual(_mica.blocks!.map(({ block }) => block), [
      { _block: "quote", text: 'They built our house in "ten" months.\nWe would do it again.', name: "Anna Vogt", photo: { src: "../../media/posts/hello/anna.jpg", alt: "" } },
      { _block: "callout", tone: "info", text: "Book a time **before** you visit." },
    ]);
  });

  it("stop the build when a value is not valid, with its place", async () => {
    await assert.rejects(load('{% quote name="Anna" /%}\n'), /body/);
    await assert.rejects(load('{% callout tone="loud" /%}\n'), /tone must be one of: info, warning/);
  });

  it("come between the HTML, with the props of their components", async () => {
    const post = await load(`${TEXT}\nBye\n`);
    const { parts, attributes } = (await richTextParts(post.body, post, {}, ["quote", "callout"]))!;
    assert.deepEqual(Object.keys(attributes), []);
    assert.deepEqual(parts.map((part) => ("html" in part ? part.html : part.name)), ["<p>We build houses in the valley.</p>", "quote", "callout", "<p>Bye</p>"]);
    const callout = parts[2] as { props: Record<string, unknown> };
    assert.deepEqual(callout.props, { _block: "callout", tone: "info", text: "Book a time **before** you visit.", from: post });
  });

  it("have their place in the live preview", async () => {
    const post = await load();
    const shown = markFields(site.collections["posts"]!.fields, post as never, "posts", "hello") as unknown as Post;
    const { parts, attributes } = (await richTextParts(shown.body, shown, {}, ["quote", "callout"]))!;
    assert.equal(attributes["data-mica-field"], '["posts","hello","body"]');
    assert.deepEqual(parts.map((part) => ("html" in part ? part.html : part.place)), ['<p data-mica-block="0">We build houses in the valley.</p>', "1", "2"]);
  });

  it("need a component, and the data of the entry", async () => {
    const post = await load();
    await assert.rejects(richTextParts(post.body, post, {}, ["quote"]), /has the block "callout", but <RichText> has no component for it/);
    await assert.rejects(richTextParts(post.body, null, {}, ["quote", "callout"]), /does not know the values of the block "quote"/);
  });

  it("are left out of the string of renderRichText, with a warning", async (context) => {
    const warn = context.mock.method(console, "warn", () => undefined);
    const post = await load();
    assert.equal(await renderRichText(post.body, post), "<article><p>We build houses in the valley.</p></article>");
    assert.match(String(warn.mock.calls[0]!.arguments[0]), /has the block "quote", which renderRichText leaves out/);
  });

  it("are not lost without a message when the data is missing", async (context) => {
    const warn = context.mock.method(console, "warn", () => undefined);
    await renderRichText('{% banner text="A" /%}');
    assert.match(String(warn.mock.calls[0]?.arguments[0]), /The tag "banner" in a rich text gives no output/);
  });

  it("have their place with a `document` node of the site", async () => {
    const post = await load();
    const names = async (document: object) => (await richTextParts(post.body, post, { config: { nodes: { document } } }, ["quote", "callout"]))!.parts.map((part) => ("html" in part ? "html" : part.name));
    assert.deepEqual(await names({}), ["html", "quote", "callout"]);
    assert.deepEqual(await names({ render: "div" }), ["html", "quote", "callout"]);
    const wrapped = { transform: (node: Node, config: Config) => new Tag("div", {}, [new Tag("div", {}, node.transformChildren(config))]) };
    await assert.rejects(names(wrapped), /must keep them at the top level/);
  });

  it("leave a tag of the site's own configuration alone", async () => {
    const post = await load();
    const html = await renderRichText(post.body, post, { config: { tags: { callout: { render: "aside" }, quote: { render: "q" } } } });
    assert.match(html, /<aside><p>Book a time/);
  });
});
