import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { collection, defineSite, id, text, type PluginIssuesRequest, type PluginText } from "@micacms/core";

import spellcheck, { type SpellcheckOptions } from "../src/index.js";
import { declaration, issues } from "../src/server.js";

const GERMAN = { de: "@cspell/dict-de-de" };

function check(texts: PluginText[], options: SpellcheckOptions = {}, words: string[] = []) {
  const plugin = spellcheck(options);
  const collections: PluginIssuesRequest["collections"] = options.dictionary ? { [options.dictionary]: words.map((word) => ({ id: word, data: { word } })) } : {};
  return Promise.resolve(issues({ document: { kind: "singleton", name: "site" }, data: {}, texts, options: plugin.options ?? {}, collections }));
}

const wordsOf = async (value: string, options?: SpellcheckOptions, words?: string[]) =>
  (await check([{ path: "body", text: value }], options, words)).map(({ range }) => value.slice(range!.start, range!.end));

describe("the model entry point", () => {
  it("is an item that defineSite takes, with the collection that it reads", () => {
    const fields = { word: text(), id: id({ from: "word" }) };
    const site = defineSite({ collections: { glossary: collection({ label: "Glossary", fields }) }, plugins: [spellcheck({ dictionary: "glossary" })] });
    assert.deepEqual(site.plugins, [
      { name: "spellcheck", package: "@micacms/plugin-spellcheck", options: { language: "en", languages: {}, dictionary: "glossary" }, collections: ["glossary"] },
    ]);
    assert.equal(site.plugins![0]!.name, declaration.name);
  });

  it("needs a dictionary for the language of the site", () => {
    assert.throws(() => spellcheck({ language: "de" }), /`languages` has no dictionary for it/);
    assert.doesNotThrow(() => spellcheck({ language: "de-ch", languages: GERMAN }));
    assert.throws(() => spellcheck({ language: "../x" }), /is not a language/);
  });
});

describe("the issues hook", () => {
  it("names each unknown word with its place and what can replace it", async () => {
    const [issue, ...others] = await check([{ path: "title", text: "A grate houses contnt here" }]);
    assert.deepEqual(others, []);
    assert.equal(issue!.path, "title");
    assert.deepEqual(issue!.range, { start: 15, end: 21 });
    assert.ok(issue!.suggestions!.includes("content"));
    assert.equal(issue!.add, undefined);
  });

  it("puts the correction of a common mistake first", async () => {
    const [issue] = await check([{ path: "title", text: "A grat day" }]);
    assert.equal(issue!.suggestions![0], "great");
  });

  it("does not check an address", async () => {
    assert.deepEqual(await wordsOf("See https://exampel.com/pagge, exampel.org or write to infoo@exampel.org"), []);
  });

  it("knows the words of the dictionary collection, and proposes to add one", async () => {
    const options = { dictionary: "glossary" };
    assert.deepEqual(await wordsOf("Zyxcorp and Quuxly Labz", options, ["Zyxcorp", "Quuxly Labz"]), []);
    const [issue] = await check([{ path: "title", text: "Zyxcorp" }], options);
    assert.deepEqual(issue!.add, { label: "Add to the dictionary", collection: "glossary", data: { word: "Zyxcorp" } });
  });

  it("knows the names of the entries of the site, in each language", async () => {
    const options = { names: { places: "title" } };
    const plugin = spellcheck({ ...options, dictionary: "glossary" });
    assert.deepEqual(plugin.collections, ["glossary", "places"]);
    const collections = { places: [{ id: "a", data: { title: "Piz Quuxly (Zyxcorp)" } }, { id: "b", data: { title: { en: "Vlorbach", de: "Vlorbächli" } } }, { id: "c", data: {} }] };
    const texts = [{ path: "body", text: "From Quuxly to Zyxcorp, Vlorbach, Vlorbächli and Blorptown" }];
    const found = await issues({ document: { kind: "singleton", name: "site" }, data: {}, texts, options: spellcheck(options).options ?? {}, collections });
    assert.deepEqual(found.map(({ range }) => texts[0]!.text.slice(range!.start, range!.end)), ["Blorptown"]);
  });

  it("does not propose the word itself", async () => {
    const [issue] = await check([{ path: "title", text: "Wir gondeln nach oben" }], { language: "de", languages: GERMAN });
    assert.ok(!issue?.suggestions?.includes("gondeln"));
  });

  it("proposes a word once, with the capital letter of the marked word", async () => {
    const [issue] = await check([{ path: "title", text: "Die Grantkante" }], { language: "de", languages: GERMAN });
    const suggestions = issue!.suggestions!;
    assert.ok(suggestions.length > 1 && suggestions.length <= 3, suggestions.join());
    assert.equal(new Set(suggestions.map((word) => word.toLowerCase())).size, suggestions.length, suggestions.join());
    assert.ok(suggestions.every((word) => /^\p{Lu}/u.test(word)), suggestions.join());
  });

  it("marks a word with capital letters in it as one word", async () => {
    const found = await check([{ path: "title", text: "Schreib per WhatsApp oder OpenStreetMap." }], { language: "de", languages: GERMAN, dictionary: "words" });
    assert.deepEqual(found.map((issue) => [issue.range, issue.suggestions, issue.add?.data]), [
      [{ start: 12, end: 20 }, [], { word: "WhatsApp" }],
      [{ start: 26, end: 39 }, [], { word: "OpenStreetMap" }],
    ]);
  });

  it("checks each text in its own language, and leaves out one without a dictionary", async () => {
    const found = await check(
      [
        { path: "title.en", text: "The house is beautifull", locale: "en" },
        { path: "title.de", text: "Das Haus ist shcön", locale: "de" },
        { path: "title.de-ch", text: "Die Grösse des Hauses ist shcön", locale: "de-ch" },
        { path: "title.fr", text: "La maizon est jolii", locale: "fr" },
      ],
      { languages: GERMAN },
    );
    assert.deepEqual(found.map((issue) => issue.path), ["title.en", "title.de", "title.de-ch"]);
    assert.ok(found[1]!.suggestions!.includes("schön"));
  });

  it("says which dictionary is not installed", async () => {
    await assert.rejects(check([{ path: "title", text: "Ciao" }], { language: "it", languages: { it: "@cspell/dict-it-it" } }), /@cspell\/dict-it-it is not installed/);
  });
});
