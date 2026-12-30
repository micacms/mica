/** A `blocks()` field on the website: the example is the format fixture `blocks` of `@micacms/core`. */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";

import { parse } from "@astrojs/compiler-rs";
import { block, blocks, collection, defineSite, id, isRecord, memorySource, readManifest, text } from "@micacms/core/internal";
import { z } from "zod";

import { localize, micaCollections, type CollectionDocument, type LoaderContext } from "../src/index.js";
import { markFields } from "../src/preview/mark.js";
import { decodeMarkers } from "../src/preview/markers.js";
import { markAstro } from "../src/preview/templates.js";

const FIXTURE = join(import.meta.dirname, "../../core/test/fixtures/format/blocks");
const { site } = readManifest(JSON.parse(readFileSync(join(FIXTURE, "model.json"), "utf8")));
const content = join(FIXTURE, "content");
const files = Object.fromEntries(
  readdirSync(content, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .map((path) => [relative(content, path).split("\\").join("/"), readFileSync(path, "utf8")]),
);

type Part = Record<string, unknown>;

async function load(overrides: Record<string, string> = {}): Promise<Map<string, { parts: Part[] }>> {
  const pages = micaCollections(site, { source: memorySource({ ...files, "media/house.jpg": "jpeg", ...overrides }) })["pages"]!;
  const entries = new Map<string, { parts: Part[] }>();
  // Astro's `image()` gives metadata; here the path, so that the test sees where it points.
  const schema = pages.schema({ image: () => z.string() } as never) as z.ZodType;
  const log = () => undefined;
  await pages.loader.load({
    store: { clear: () => entries.clear(), set: (entry: { id: string; data: { parts: Part[] } }) => !!entries.set(entry.id, entry.data), keys: () => [...entries.keys()] },
    logger: { info: log, warn: log, error: log, debug: log },
    meta: { get: () => undefined, set: log },
    parseData: ({ data }: { data: unknown }) => schema.parseAsync(data),
    generateDigest: () => "",
  } as unknown as LoaderContext);
  return entries;
}

describe("a blocks() field on the website", () => {
  it("gives the values of each block, with its name and without its key", async () => {
    const { parts } = (await load()).get("home")!;
    assert.deepEqual(parts.map((part) => part["_block"]), ["imageText", "quote"]);
    assert.equal(parts.some((part) => "_key" in part), false);
    assert.deepEqual(parts[0]!["image"], { src: "../../media/house.jpg", alt: "The house" });
    assert.equal(parts[1]!["text"], "They built our house in **ten months**.");
    assert.equal((localize(site, "pages", { parts }, "en") as { parts: Part[] }).parts[0]!["heading"], "About us");
  });

  it("stops the build at a block that the field does not permit, and names it", async () => {
    const home = JSON.parse(files["pages/home/index.json"]!);
    home.parts[0]._block = "video";
    await assert.rejects(load({ "pages/home/index.json": JSON.stringify(home) }), /the block \\?"video\\?" is not permitted here/);
  });

  it("marks the values in a block for the live preview, and not the block's name", () => {
    const data = JSON.parse(files["pages/home/index.json"]!) as Record<string, unknown> & { parts: Part[] };
    const { parts } = markFields(site.collections["pages"]!.fields, data, "pages", "home") as typeof data;
    assert.deepEqual(decodeMarkers(parts[1]!["name"] as string), [{ document: "pages", id: "home", path: "parts.1.name" }]);
    assert.ok(isRecord(parts[0]!["heading"]));
    assert.equal(parts[1]!["_block"], "quote");
  });

  it("finds the block that a template passes to a component", () => {
    const source = '---\nconst { page } = Astro.props;\n---\n<main>{page.data.parts.map((part) => part._block === "quote" && <Quote {...part} />)}</main>\n';
    assert.match(markAstro(source, parse as never, true), /<Quote \{\.\.\.part\} data-mica-props=\{__mica\.passed\(\["\*", \[typeof Quote !== "string" && part, \[\], \{ in: \[page, \["data","parts"\]/);
  });
});

/** Compiles only when `A` and `B` are the same type. */
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
function expectType<T extends true>(): T | void {}

describe("the type of a blocks() field on the website", () => {
  const typed = defineSite({
    collections: { pages: collection({ label: "Pages", fields: { id: id(), parts: blocks({ blocks: ["quote"] }) } }) },
    blocks: { quote: block({ label: "Quote", fields: { text: text({ required: true }) } }), cta: block({ label: "Call to action", fields: {} }) },
  });

  it("has the permitted blocks and their values", () => {
    type Item = CollectionDocument<typeof typed, "pages">["parts"][number];
    expectType<Equal<Item["_block"], "quote">>();
    expectType<Equal<Item["text"], string>>();
  });
});
