/** The messages of the core and the server in the editor's language. */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { color, date, email, location, media, number, repeater, select, tags, text, url, validateFields, type FieldMap } from "@micacms/core/internal";

import { languageChoice } from "../src/lib/language.js";
import { inLanguage, shownIssue } from "../src/lib/messages.js";

afterEach(() => (languageChoice.value = "system"));

const fields: FieldMap = {
  title: text({ label: "Titel", required: true, minLength: 3, maxLength: 5 }),
  code: text({ label: "Code", pattern: "^[A-Z]{2}$" }),
  price: number({ label: "Preis", min: 1, max: 9 }),
  pieces: number({ label: "Stück", integer: true }),
  day: date({ label: "Tag", min: "2026-01-01", max: "2026-12-31" }),
  mail: email({ label: "Mail" }),
  site: url({ label: "Website" }),
  tint: color({ label: "Farbe" }),
  kind: select({ label: "Art", options: ["a", "b"] }),
  words: tags({ label: "Wörter", max: 1 }),
  rows: repeater({ label: "Zeilen", fields: { name: text({ label: "Name" }) }, min: 2, max: 3 }),
  photo: media({ label: "Foto", required: true }),
  place: location({ label: "Ort" }),
};

const WRONG: Array<Record<string, unknown>> = [
  { title: "", photo: null },
  { title: "ab", code: "x", price: 0, pieces: 1.5, day: "2025-01-01", mail: "x", site: "x", tint: "x", kind: "c", words: ["a", "a"], rows: [{ name: "x" }] },
  { title: "abcdefg", price: 10, day: "2027-01-01", site: "ftp://example.com", words: ["a", "b"], rows: [{}, {}, {}, {}] },
  { price: "x", day: "x", photo: { path: "/media/house.jpg", alt: "" } },
];

describe("messages in German", () => {
  it("has each rule that an editor can break in a field", () => {
    languageChoice.value = "de";
    const messages = WRONG.flatMap((values) => {
      const result = validateFields(fields, values);
      return result.ok ? [] : result.issues.map((issue) => issue.message);
    });
    assert.ok(messages.length > 20, `only ${messages.length} messages`);
    assert.deepEqual(messages.filter((message) => inLanguage(message) === message), []);
  });

  it("keeps the names and the numbers of a message", () => {
    languageChoice.value = "de";
    assert.equal(inLanguage("Title is required."), "«Title» fehlt noch.");
    assert.equal(inLanguage("Title can have at most 120 characters (now 134)."), "«Title» darf höchstens 120 Zeichen haben, jetzt sind es 134.");
    assert.equal(inLanguage("Gallery allows at most 1 item."), "«Gallery» darf höchstens 1 Eintrag haben.");
    assert.equal(inLanguage("Projects: order"), "Projects: Reihenfolge");
    assert.equal(inLanguage("This field takes Images or PDF documents. This file is one of the CSV tables."), "Dieses Feld nimmt nur: Bilder, PDF-Dokumente.");
  });

  it("leaves a message that it does not know, and every message in English", () => {
    assert.equal(shownIssue({ message: "Title is required." }), "Title is required.");
    assert.equal(shownIssue(undefined), null);
    languageChoice.value = "de";
    assert.equal(inLanguage("Use two capital letters, like CH."), "Use two capital letters, like CH.");
  });
});
