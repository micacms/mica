/** What the New dialog of a relation asks, and the values that it starts with. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { boolean, date, expandLocalized, id, media, object, relation, select, siteLocales, text, type FieldMap } from "@micacms/core/internal";

import { neededFields, newEntryValues } from "../src/lib/new-entry.js";

/** A collection with these fields as the server sends it. */
function model(fields: FieldMap, locales?: string[]) {
  const map = expandLocalized(fields, siteLocales({ locales }), "things");
  return { fields: map, titleField: "name", idField: Object.keys(map).find((key) => map[key]!.kind === "id") ?? null };
}
const keys = (fields: FieldMap) => [...neededFields(model(fields))];

describe("the fields of the New dialog", () => {
  it("are the title and what stops the publication of an empty entry, in the order of the model", () => {
    assert.deepEqual(
      keys({
        region: relation({ collection: "things", required: true }),
        note: text(),
        name: text(),
        seo: object({ fields: { title: text({ required: true }) } }),
        extra: object({ fields: { title: text() } }),
        photo: media({ required: true }),
      }),
      ["region", "name", "seo", "photo"],
    );
  });

  it("leave out what has a default, and what the editor cannot fill in", () => {
    assert.deepEqual(
      keys({
        name: text({ required: true }),
        kind: select({ options: [{ value: "a", label: "A" }, { value: "b", label: "B" }], default: "a", required: true }),
        shown: boolean({ required: true }),
        since: date({ required: true, readonly: true }),
        old: text({ required: true, hidden: true }),
      }),
      ["name"],
    );
  });

  it("have the ID only when it follows no other field", () => {
    assert.deepEqual(keys({ name: text({ required: true }), slug: id({ from: "name" }) }), ["name"]);
    assert.deepEqual(keys({ name: text({ required: true }), slug: id() }), ["name", "slug"]);
  });
});

describe("the values of a new entry", () => {
  it("start with the defaults, and the typed text as the title", () => {
    const things = model({ name: text(), kind: select({ options: [{ value: "a", label: "A" }, { value: "b", label: "B" }], default: "a" }) });
    assert.deepEqual(newEntryValues(things, "Tätsch"), { name: "Tätsch", kind: "a" });
    assert.deepEqual(newEntryValues(things, ""), { name: null, kind: "a" });
  });

  it("put the title of a localized field into the main language", () => {
    const things = model({ name: text({ localized: true }) }, ["de", "fr"]);
    assert.deepEqual(newEntryValues(things, "Tätsch", "de"), { name: { de: "Tätsch", fr: null } });
  });

  it("leave a title that is no text empty", () => {
    const things = model({ name: date() });
    assert.deepEqual(newEntryValues(things, "Tätsch"), { name: null });
  });
});
