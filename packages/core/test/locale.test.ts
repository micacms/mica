/** Localized fields (docs/adr/0042-localized-fields.md): the expansion, the model rules, the stored form and the fallback. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  collection,
  compareEntries,
  createManifest,
  defaultValues,
  defineSite,
  duplicateLocalizedIds,
  entryTitle,
  id,
  localesOf,
  localize,
  location,
  media,
  missingTranslations,
  ModelError,
  object,
  parseEntry,
  readManifest,
  repeater,
  richText,
  serializeEntry,
  singleton,
  text,
  validateFields,
  type InferCollection,
  type Localize,
  type LocalizedValue,
  type LocationValue,
  type MediaFileValue,
} from "../src/internal.js";

/** Compiles only when `A` and `B` are the same type. */
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

const pages = collection({
  label: "Pages",
  fields: {
    id: id(),
    title: text({ label: "Title", required: true, maxLength: 20, localized: true }),
    body: richText({ localized: true }),
    legal: text({ localized: { fallback: false } }),
    image: media({ accept: "image" }),
    place: location(),
    sections: repeater({ fields: { heading: text({ localized: true }) } }),
  },
});

const site = () => defineSite({ locales: ["de", "en", "fr"], defaultLocale: "de", fallback: { fr: "en" }, collections: { pages } });

describe("a localized field", () => {
  it("is an object with one field for each locale, and required and default go to the default locale", () => {
    const title = site().collections.pages.fields.title;
    assert.equal(title.kind, "object");
    const fields = (title as unknown as { fields: Record<string, { kind: string; required?: boolean; label?: string }> }).fields;
    assert.deepEqual(Object.keys(fields), ["de", "en", "fr"]);
    assert.equal(fields["de"]!.required, true);
    assert.equal(fields["en"]!.required, undefined);
    assert.equal(fields["en"]!.kind, "text");
    assert.equal(fields["en"]!.label, "Title (EN)");
    assert.equal((title as { label?: string }).label, "Title");
  });

  it("expands inside a repeater's rows", () => {
    const sections = site().collections.pages.fields.sections as unknown as { fields: { heading: { kind: string } } };
    assert.equal(sections.fields.heading.kind, "object");
  });

  it("is stored as the object pattern, with a Markdoc file for each locale", () => {
    const { fields } = site().collections.pages;
    const stored = serializeEntry(fields, { id: "about", title: { de: "Über uns", en: "About us" }, body: { de: "Text.", en: "Text." } });
    assert.deepEqual(Object.keys(stored.documents).sort(), ["body.de.mdoc", "body.en.mdoc"]);
    assert.deepEqual(JSON.parse(stored.data).title, { de: "Über uns", en: "About us", fr: null });
    const read = parseEntry(fields, { data: stored.data, documents: stored.documents });
    assert.deepEqual(read["body"], { de: "Text.", en: "Text.", fr: null });
  });

  it("needs a value in the default locale only", () => {
    const { fields } = site().collections.pages;
    const missing = validateFields(fields, { id: "about", title: { en: "About us" } });
    assert.equal(missing.ok, false);
    assert.deepEqual(!missing.ok && missing.issues.map((issue) => issue.path), ["title.de"]);
    assert.equal(validateFields(fields, { id: "about", title: { de: "Über uns" } }).ok, true);
    const long = validateFields(fields, { id: "about", title: { de: "Über uns", fr: "Une phrase beaucoup trop longue" } });
    assert.deepEqual(!long.ok && long.issues.map((issue) => issue.path), ["title.fr"]);
  });

  it("gives its default to the default locale", () => {
    const local = defineSite({ locales: ["de", "en"], collections: { pages: collection({ label: "Pages", fields: { id: id(), title: text({ default: "Neu", localized: true }) } }) } });
    assert.deepEqual(defaultValues(local.collections.pages.fields)["title"], { de: "Neu", en: null });
  });

  it("names the title of an entry in the first locale that has one", () => {
    assert.equal(entryTitle(site().collections.pages, { id: "about", title: { de: null, en: "About us" } }), "About us");
  });

  it("comes back from the manifest as it went in", () => {
    const written = createManifest(site(), "@micacms/astro");
    assert.deepEqual(written.locales, ["de", "en", "fr"]);
    const read = readManifest(JSON.parse(JSON.stringify(written)));
    assert.deepEqual(read.site.collections["pages"]!.fields, site().collections.pages.fields);
    assert.equal(read.site.defaultLocale, "de");
    assert.deepEqual(read.site.fallback, { fr: "en" });
    assert.equal(read.readOnly.size, 0);
  });

  it("puts the default locale first, and names each locale's field by the key in words", () => {
    const local = defineSite({ locales: ["de", "en"], defaultLocale: "en", collections: { pages: collection({ label: "Pages", fields: { id: id(), metaTitle: text({ localized: true }) } }) } });
    const fields = (local.collections.pages.fields.metaTitle as unknown as { fields: Record<string, { label: string }> }).fields;
    assert.deepEqual(Object.keys(fields), ["en", "de"]);
    assert.equal(fields["de"]!.label, "Meta title (DE)");
    assert.equal(entryTitle(local.collections.pages, { id: "x", metaTitle: { de: "Hallo", en: "Hello" } }), "Hello");
  });

  it("sorts by the value of the default locale", () => {
    const local = defineSite({
      locales: ["de", "en"],
      collections: { pages: collection({ label: "Pages", defaultSort: { field: "title", direction: "asc" }, fields: { id: id(), title: text({ localized: true }) } }) },
    });
    const entries = [
      { position: 0, data: { title: { de: "Zebra", en: "Apple" } } },
      { position: 1, data: { title: { de: "Affe", en: "Zoo" } } },
    ];
    assert.deepEqual([...entries].sort(compareEntries(local.collections.pages)).map((entry) => entry.position), [1, 0]);
  });

  it("accepts the object pattern with the locales as keys", () => {
    const local = defineSite({
      locales: ["de", "en-us"],
      collections: { pages: collection({ label: "Pages", fields: { id: id(), title: object({ localized: true, fields: { de: text(), "en-us": text() } }) } }) },
    });
    assert.equal(local.defaultLocale, "de");
    assert.ok(local.collections.pages.fields.title);
  });
});

describe("the model rules of localized fields", () => {
  const model = (fields: Record<string, unknown>, locales: string[] | null = ["de", "en"]) => () =>
    defineSite({ ...(locales ? { locales } : {}), collections: { pages: collection({ label: "Pages", fields: { id: id(), ...fields } as never }) } });

  it("need locales on the site", () => {
    assert.throws(model({ title: text({ localized: true }) }, null), (error: Error) => error instanceof ModelError && /no locales/.test(error.message));
  });

  it("refuse a localized ID field of a collection", () => {
    assert.throws(
      () => defineSite({ locales: ["de"], collections: { pages: collection({ label: "Pages", fields: { id: id({ localized: true }) } }) } }),
      /cannot be localized/,
    );
  });

  it("refuse a localized ID that follows another field", () => {
    assert.throws(model({ title: text({ localized: true }), slug: id({ from: "title", localized: true }) }), /cannot follow another field/);
  });

  it("refuse a container or a localized field in the stored form", () => {
    assert.throws(model({ title: object({ localized: true, fields: { de: object({ fields: {} }), en: text() } }) }), /Localize the fields inside/);
    assert.throws(model({ title: object({ localized: true, fields: { de: text({ localized: true }), en: text() } }) }), /Localize the fields inside/);
  });

  it("refuse a localized container", () => {
    assert.throws(model({ seo: object({ localized: true, fields: { title: text() } }) }), /Localize the fields inside/);
    assert.throws(model({ rows: repeater({ localized: true, fields: { title: text() } }) }), /Localize the fields of its rows/);
  });

  it("refuse locales that cannot be keys and file names", () => {
    assert.throws(model({}, []), /must be a list/);
    assert.throws(model({}, ["de", "en.us"]), /letters, digits and hyphens/);
    assert.throws(model({}, ["en-us", "en-US"]), /differ only in case/);
    assert.throws(model({}, ["de", "de"]), /twice/);
    assert.throws(() => defineSite({ locales: ["de"], defaultLocale: "en", collections: {} }), /not one of the locales/);
    assert.throws(() => defineSite({ locales: ["de", "en"], fallback: { en: "fr" }, collections: {} }), /must name two of the locales/);
    assert.throws(() => defineSite({ locales: ["de", "en", "fr"], fallback: { en: "fr", fr: "en" }, collections: {} }), /circle/);
  });
});

describe("localize", () => {
  const data = {
    id: "about",
    title: { de: "Über uns", en: "About us", fr: null },
    body: { de: "Text.", en: null, fr: null },
    legal: { de: "AGB", en: null, fr: null },
    image: { path: "/media/a.png" },
    sections: [{ heading: { de: "Eins", en: "One", fr: "Un" } }],
  };

  it("gives the value of the locale", () => {
    const fields = site().collections.pages.fields;
    assert.deepEqual(localize(site(), fields, data, "de"), {
      id: "about",
      title: "Über uns",
      body: "Text.",
      legal: "AGB",
      image: { path: "/media/a.png" },
      sections: [{ heading: "Eins" }],
    });
  });

  it("falls back through the chain, then to the default locale", () => {
    const fields = site().collections.pages.fields;
    const fr = localize(site(), fields, data, "fr");
    assert.equal(fr.title, "About us");
    assert.equal(fr.body, "Text.");
    assert.equal(fr.sections[0]!.heading, "Un");
  });

  it("keeps a missing value empty with fallback: false", () => {
    assert.equal(localize(site(), site().collections.pages.fields, data, "en").legal, null);
  });

  it("refuses a locale that the site does not have", () => {
    assert.throws(() => localize(site(), site().collections.pages.fields, data, "it"), /not a locale/);
  });
});

describe("the types of localized fields", () => {
  it("are a value for each locale, and one value after localize", () => {
    type Page = InferCollection<typeof pages>;
    const title: Equal<Page["title"], LocalizedValue<string, string>> = true;
    const localized: Equal<Localize<Page>["body"], string | null> = true;
    const shared: Equal<Localize<Page>["image"], MediaFileValue | null> = true;
    const row: Equal<Localize<Page>["sections"][number]["heading"], string | null> = true;
    const pair: Equal<Localize<Page>["place"], LocationValue | null> = true;
    assert.ok(title && localized && shared && row && pair);
  });

  it("are never null after localize when required, because each fallback chain ends in the default locale", () => {
    type Page = InferCollection<typeof pages>;
    const required: Equal<Localize<Page>["title"], string> = true;
    const notes = collection({ label: "Notes", fields: { id: id(), legal: text({ required: true, localized: { fallback: false } }) } });
    const noFallback: Equal<Localize<InferCollection<typeof notes>>["legal"], string | null> = true;
    assert.ok(required && noFallback);
  });

  it("leave a singleton without localized fields as it is", () => {
    const settings = singleton({ label: "Settings", fields: { name: text() } });
    const same: Equal<Localize<InferCollection<typeof pages>>["id"], string> = true;
    assert.ok(same && settings);
  });
});

describe("duplicateLocalizedIds", () => {
  const model = defineSite({
    locales: ["de", "en", "fr"],
    defaultLocale: "de",
    fallback: { fr: "en" },
    collections: {
      pages: collection({ label: "Pages", fields: { id: id(), slug: id({ localized: true }), title: text({ localized: true }) } }),
    },
  });
  const fields = model.collections.pages.fields;

  it("finds a slug that another entry has in the same locale", () => {
    const issues = duplicateLocalizedIds(model, fields, "about", { slug: { de: "ueber-uns", en: "about-us", fr: null } }, [
      ["team", { slug: { de: "ueber-uns", en: "team", fr: null } }],
    ]);
    assert.deepEqual(issues.map((issue) => issue.path), ["slug.de"]);
    assert.match(issues[0]!.message, /"ueber-uns" is also the DE value of "team"/);
  });

  it("compares the values that the website uses, with the fallback", () => {
    // French falls back to English: both pages are /fr/same.
    const issues = duplicateLocalizedIds(model, fields, "a", { slug: { de: "a", en: "same", fr: null } }, [["b", { slug: { de: "b", en: null, fr: "same" } }]]);
    assert.deepEqual(issues.map((issue) => issue.path), ["slug.fr"]);
  });

  it("reports one shared value once, in the locale where the entries have it, not in the locales that fall back to it", () => {
    const issues = duplicateLocalizedIds(model, fields, "a", { slug: { de: "x", en: null, fr: null } }, [["b", { slug: { de: "x", en: null, fr: null } }]]);
    assert.deepEqual(issues.map((issue) => issue.path), ["slug.de"]);
  });

  it("does not compare an entry with itself, nor a text that is no ID", () => {
    const data = { slug: { de: "x", en: null, fr: null }, title: { de: "Gleich", en: null, fr: null } };
    assert.deepEqual(duplicateLocalizedIds(model, fields, "a", data, [["a", data], ["b", { slug: { de: "y" }, title: { de: "Gleich" } }]]), []);
  });
});

describe("missingTranslations", () => {
  it("counts the values that the default locale has and a locale does not, in rows too", () => {
    const model = site();
    const data = { title: { de: "Über uns", en: "About us", fr: null }, body: { de: "Text", en: null, fr: null }, sections: [{ heading: { de: "Eins", en: null } }] };
    const fields = model.collections.pages.fields;
    assert.equal(missingTranslations(model, fields, data, "de"), 0);
    assert.equal(missingTranslations(model, fields, data, "en"), 2);
    assert.equal(missingTranslations(model, fields, data, "fr"), 3);
  });

  it("does not count a value that the default locale lacks too", () => {
    const model = site();
    assert.equal(missingTranslations(model, model.collections.pages.fields, { title: { de: "Über uns", en: "About" }, legal: { de: null, en: null } }, "en"), 0);
  });
});

describe("localesOf", () => {
  it("gives the default locale, and each locale with all required localized values of its own", () => {
    const model = site();
    const fields = model.collections.pages.fields;
    assert.deepEqual(localesOf(model, fields, { title: { de: "Über uns", en: "About us", fr: null }, body: { fr: "Texte" } }), ["de", "en"]);
    // A fallback is no translation: French falls back to English, but has no value of its own.
    assert.deepEqual(localesOf(model, fields, { title: { de: "Über uns", en: "About us" } }), ["de", "en"]);
    assert.deepEqual(localesOf(model, fields, { title: { de: "Über uns", fr: "À propos" } }), ["de", "fr"]);
  });

  it("needs at least one value of its own when no localized field is required", () => {
    const model = defineSite({ locales: ["de", "en"], collections: { posts: collection({ label: "Posts", fields: { id: id(), title: text({ localized: true }), image: media() } }) } });
    const fields = model.collections.posts.fields;
    assert.deepEqual(localesOf(model, fields, { title: { de: "Hallo", en: null } }), ["de"]);
    assert.deepEqual(localesOf(model, fields, { title: { de: null, en: "Hello" } }), ["de", "en"]);
  });

  it("gives every locale for a model without localized fields, and none for a site without locales", () => {
    const model = defineSite({ locales: ["de", "en"], collections: { tags: collection({ label: "Tags", fields: { id: id(), name: text() } }) } });
    assert.deepEqual(localesOf(model, model.collections.tags.fields, { name: "Astro" }), ["de", "en"]);
    const plain = defineSite({ collections: { tags: collection({ label: "Tags", fields: { id: id(), name: text() } }) } });
    assert.deepEqual(localesOf(plain, plain.collections.tags.fields, { name: "Astro" }), []);
  });
});
