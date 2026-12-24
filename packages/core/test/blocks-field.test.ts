/**
 * The `blocks()` field (docs/adr/0052-blocks-field.md). The example is the format fixture `blocks`, which the tests of
 * the other packages read too: `conformance.test.ts` reads it and writes it back.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import {
  block,
  blocks,
  collection,
  createManifest,
  declaresDocument,
  defaultValues,
  defineSite,
  documentLinks,
  documentPath,
  hasLocalizedFields,
  id,
  localesOf,
  localize,
  location,
  mapHosts,
  missingTranslations,
  ModelError,
  object,
  parseEntry,
  readManifest,
  documentField,
  relinkReferences,
  repeater,
  richText,
  serializeEntry,
  singleton,
  text,
  validateFields,
  walkFields,
  type AnyField,
  type BlocksOptions,
  type InferCollection,
  type SiteBlocks,
} from "../src/internal.js";

const FIXTURE = join(import.meta.dirname, "fixtures/format/blocks");
const manifest = () => JSON.parse(readFileSync(join(FIXTURE, "model.json"), "utf8"));
const file = (name: string) => readFileSync(join(FIXTURE, "content/pages/home", name), "utf8");

const { site } = readManifest(manifest());
const { fields } = site.collections["pages"]!;
const files = () => ({ data: file("index.json"), documents: { "parts.k7f3a9.text.mdoc": file("parts.k7f3a9.text.mdoc") } });
const home = () => parseEntry(fields, files()) as { parts: Array<Record<string, any>>; [key: string]: unknown };

/** An item of a block that the field does not permit: from a newer model, or a block that the model lost. */
const unknown = { _key: "kother", _block: "video", clip: { path: "/media/film.mp4" }, _note: 1 };

describe("a blocks() field in the model", () => {
  const model = (options: object, more: Record<string, AnyField> = {}) =>
    defineSite({
      locales: ["en", "de"],
      collections: { pages: collection({ label: "Pages", fields: { title: text(), id: id(), parts: blocks({ blocks: ["quote"], ...options } as BlocksOptions), ...more } }) },
      blocks: { quote: block({ label: "Quote", fields: { text: text({ localized: true }) } }) },
    });

  it("has the permitted blocks in the site, and only their names in the manifest", () => {
    const definition = (def: { fields: Record<string, AnyField> }) => (def.fields["parts"] as { definitions?: object }).definitions;
    const made = model({});
    assert.deepEqual(definition(made.collections.pages), made.blocks);
    const written = JSON.parse(JSON.stringify(createManifest(made, "test")));
    assert.equal(JSON.stringify(written.collections).includes("definitions"), false);
    assert.deepEqual(readManifest(structuredClone(written)).site.collections["pages"]!.fields, made.collections.pages.fields);
    assert.deepEqual(manifest(), JSON.parse(JSON.stringify(createManifest(site, "fixture"))));
  });

  const nested = { parts: blocks({ blocks: ["quote"] }) };
  const refused: Array<[string, object, Record<string, AnyField>, RegExp]> = [
    ["no block", { blocks: [] }, {}, /must name one block or more/],
    ["a list that is not a list", { blocks: "quote" }, {}, /must name one block or more/],
    ["an unknown block", { blocks: ["quote", "video"] }, {}, /permits the unknown block "video"\. Blocks of the site: quote/],
    ["a block twice", { blocks: ["quote", "quote"] }, {}, /has the block "quote" in its list twice/],
    ["a minimum above the maximum", { min: 3, max: 2 }, {}, /min above its upper bound/],
    ["localized", { localized: true }, {}, /is a localized list of blocks\. Localize the fields of the blocks instead/],
    ["in a repeater", {}, { rows: repeater({ fields: nested }) }, /"collections\.pages\.rows\.parts" is in a block or in a repeater/],
    ["in an object in a repeater", {}, { rows: repeater({ fields: { group: object({ fields: nested }) } }) }, /"collections\.pages\.rows\.group\.parts" is in a block or in a repeater/],
  ];
  for (const [name, options, more, message] of refused) {
    it(`refuses ${name}`, () => assert.throws(() => model(options, more), (error: unknown) => error instanceof ModelError && message.test(error.message)));
  }

  it("refuses a blocks() field in a block", () => {
    assert.throws(
      () => defineSite({ collections: {}, blocks: { quote: block({ label: "Quote", fields: {} }), columns: block({ label: "Columns", fields: { group: object({ fields: nested }) } }) } }),
      /"blocks\.columns\.group\.parts" is in a block or in a repeater/,
    );
  });

  it("makes each collection that uses a block with an unknown field or file type read-only", () => {
    const newer = (field: object) => {
      const raw = manifest();
      raw.blocks.teaser.fields.extra = field;
      raw.collections.news = { type: "collection", label: "News", fields: { id: { kind: "id" }, parts: { kind: "blocks", blocks: ["quote"] } } };
      return readManifest(raw).readOnly;
    };
    assert.deepEqual([...newer({ kind: "gpx-route" }).keys()].sort(), ["blocks.teaser", "collections.pages"]);
    assert.match(newer({ kind: "gpx-route" }).get("collections.pages")!, /"parts\.teaser\.extra" \(gpx-route\)/);
    assert.deepEqual([...newer({ kind: "media", accept: ["fit"] }).keys()].sort(), ["blocks.teaser", "collections.pages"]);
  });
});

describe("the values of a blocks() field", () => {
  it("are valid as they are stored, and start as an empty list", () => {
    assert.equal(validateFields(fields, home()).ok, true);
    assert.deepEqual(defaultValues(fields)["parts"], []);
    assert.deepEqual(parseEntry(fields, { data: "{}", documents: {} })["parts"], []);
  });

  const issues = (parts: unknown, options = {}) => {
    const result = validateFields(fields, { ...home(), parts }, options);
    return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
  };

  it("have the problems of the fields of their own block", () => {
    assert.deepEqual(issues([{ _block: "quote", text: null }, { _block: "teaser" }]).map((issue) => issue.split(":")[0]), ["parts.0.text"]);
    assert.match(issues([{ _block: "imageText", heading: { de: "Titel", en: null }, layout: "top" }])[0]!, /^parts\.0\.layout: /);
    assert.match(issues("quote")[0]!, /^parts: .*must be a list/);
    assert.match(issues(["quote"], { enforceRequired: false })[0] ?? issues(["quote"])[0]!, /^parts\.0: /);
    assert.match(issues(Array.from({ length: 21 }, () => ({ _block: "teaser" })))[0]!, /20 blocks/);
  });

  it("refuse a block that the field does not permit, by its name, but not in a draft", () => {
    assert.match(issues([unknown])[0]!, /^parts\.0: .*the block "video" is not permitted here\. Permitted: quote, imageText, teaser\.$/);
    assert.match(issues([{ text: "x" }])[0]!, /^parts\.0: .*no block name/);
    assert.match(issues([{ _block: "" }])[0]!, /^parts\.0: .*no block name/);
    const draft = validateFields(fields, { ...home(), parts: [unknown] }, { enforceRequired: false });
    assert.ok(draft.ok);
    assert.deepEqual(draft.data["parts"], [unknown]);
  });

  it("have no key on the website", () => {
    const result = validateFields(fields, home(), { rowKeys: false });
    assert.ok(result.ok);
    assert.deepEqual((result.data["parts"] as object[]).map((part) => Object.keys(part).filter((key) => key.startsWith("_"))), [["_block"], ["_block"]]);
  });
});

describe("the files of a blocks() field", () => {
  const save = (parts: unknown[], stored: object = JSON.parse(file("index.json"))) => {
    const written = serializeEntry(fields, { ...home(), parts }, stored as Record<string, unknown>);
    return { parts: JSON.parse(written.data).parts as Array<Record<string, unknown>>, documents: written.documents, data: JSON.parse(written.data) };
  };

  it("give a new item a key, first in the item, before its block", () => {
    const { parts, documents } = save([{ text: "New", _block: "quote" }, { _block: "teaser", page: "about" }]);
    assert.deepEqual(Object.keys(parts[0]!), ["_key", "_block", "name"]);
    assert.match(String(parts[1]!["_key"]), /^[a-z][a-z0-9]{3,15}$/);
    assert.deepEqual(documents, { [`parts.${String(parts[0]!["_key"])}.text.mdoc`]: "New\n" });
  });

  it("change only index.json when a block moves", () => {
    const { parts, documents } = save(home().parts.toReversed());
    assert.deepEqual(parts.map((part) => part["_key"]), ["k7f3a9", "kintro"]);
    assert.deepEqual(documents, files().documents);
  });

  it("keep the values of a block that the field does not permit, and its files", () => {
    const stored = JSON.parse(file("index.json"));
    stored.parts.push(unknown);
    const read = parseEntry(fields, { data: JSON.stringify(stored), documents: { "parts.kother.text.mdoc": "Text\n" } });
    const { parts, data, documents } = save(read["parts"] as unknown[], stored);
    assert.deepEqual(parts[2], unknown);
    assert.equal("parts.kother.text.mdoc" in documents, false);
    assert.equal(declaresDocument(fields, documentPath("parts.kother.text.mdoc"), data), false, "a save must not delete it");
  });

  it("keep a value that the block does not have, and drop the files of a block that is gone", () => {
    const stored = JSON.parse(file("index.json"));
    stored.parts[1].old = "kept";
    const { parts, data } = save([home().parts[1]], stored);
    assert.deepEqual(parts, [{ _key: "k7f3a9", _block: "quote", name: "Anna Vogt", old: "kept" }]);
    const declared = (name: string, entry = data) => declaresDocument(fields, documentPath(name), entry);
    assert.equal(declared("parts.k7f3a9.text.mdoc"), true);
    assert.equal(declared("parts.k7f3a9.other.mdoc"), false);
    assert.equal(declared("parts.k7f3a9.text.mdoc", save([]).data), true, "the block is gone");
    assert.equal(documentField(fields, data, "parts.k7f3a9.text.mdoc")?.kind, "richText");
    assert.equal(documentField(fields, save([]).data, "parts.k7f3a9.text.mdoc"), null);
  });
});

describe("the places that read every value", () => {
  it("find the fields of each item's block", () => {
    const paths: string[] = [];
    walkFields(fields, home(), (_field, _value, path) => paths.push(path.join(".")));
    for (const path of ["parts.0.heading.de", "parts.0.layout", "parts.1.text", "footer.parts.0.page"]) assert.ok(paths.includes(path), path);
    assert.equal(paths.includes("parts.1.heading"), false);

    const links = documentLinks(fields, home(), "pages/home").map((link) => (link.kind === "relation" ? link.id : link.path));
    assert.deepEqual(links, ["/media/house.jpg", "about"]);
    const relinked = relinkReferences(fields, home(), "pages", "about", "about-us") as { footer: { parts: object[] } };
    assert.deepEqual(relinked.footer.parts[0], { _key: "k2m8x4", _block: "teaser", page: "about-us" });
  });

  it("find the hosts of a map in a block", () => {
    const withMap = defineSite({
      collections: {},
      singletons: { home: singleton({ label: "Home", fields: { parts: blocks({ blocks: ["place"] }) } }) },
      blocks: { place: block({ label: "Place", fields: { where: location({ map: "liberty" }) } }) },
    });
    assert.equal(mapHosts(withMap).length > 0, true);
  });

  it("translate the fields in a block, with the same blocks in each language", () => {
    assert.equal(hasLocalizedFields(fields), true);
    const english = localize(site, fields, home(), "en").parts;
    assert.deepEqual(english.map((part) => part["_block"]), ["imageText", "quote"]);
    assert.equal(english[0]!["heading"], "About us");
    const partly = home();
    partly.parts[0]!["heading"].en = null;
    assert.equal(missingTranslations(site, fields, partly, "en"), 1);
    assert.equal(localize(site, fields, partly, "en").parts[0]!["heading"], "Über uns");
    assert.deepEqual(localesOf(site, fields, home()), ["de", "en"]);
  });
});

/** Compiles only when `A` and `B` are the same type. */
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
function expectType<T extends true>(): T | void {}

describe("the types of a blocks() field", () => {
  const typed = defineSite({
    collections: { pages: collection({ label: "Pages", fields: { id: id(), parts: blocks({ blocks: ["quote", "cta"] }) } }) },
    blocks: {
      quote: block({ label: "Quote", fields: { text: richText({ required: true }), name: text() } }),
      cta: block({ label: "Call to action", fields: { title: text({ required: true }) } }),
      other: block({ label: "Other", fields: { size: text() } }),
    },
  });
  type Pages = InferCollection<(typeof typed)["collections"]["pages"], never, SiteBlocks<typeof typed>>;
  type Part = Pages["parts"][number];

  it("tell the items apart by their block", () => {
    expectType<Equal<Part["_block"], "quote" | "cta">>();
    expectType<Equal<Extract<Part, { _block: "quote" }>["name"], string | null>>();
    expectType<Equal<Extract<Part, { _block: "cta" }>["title"], string>>();
    const show = (part: Part): string => (part._block === "quote" ? (part.name ?? part.text) : part.title);
    assert.equal(show({ _block: "cta", title: "Write to us" }), "Write to us");
  });
});
