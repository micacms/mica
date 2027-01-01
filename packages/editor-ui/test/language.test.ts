/** The editor in English and German: the choice, the texts of both languages, and what a text can hold. */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { READ_ONLY_TEXT_PARTS } from "@micacms/core/internal";

import { formatBytes, relativeTime } from "../src/lib/format.js";
import { german } from "../src/lib/german.js";
import { applyLanguage, chooseLanguage, formatLocale, inSentence, language, languageChoice, listOf, plural, t } from "../src/lib/language.js";
import { literalsOf, sourceFiles } from "./source-texts.js";

const storage = new Map<string, string>();
const page = { documentElement: { lang: "" } };

/** A browser that asks for these languages, as far as the language needs one. */
function browser(...languages: string[]): void {
  Object.defineProperty(globalThis, "navigator", { value: { language: languages[0], languages }, configurable: true });
  Object.assign(globalThis, {
    document: page,
    window: {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
      },
    },
  });
}

afterEach(() => {
  storage.clear();
  browser("en");
  applyLanguage();
});

describe("the choice of the language", () => {
  it("follows the browser: its first language that the editor has, else English", () => {
    browser("fr-CH", "de-CH", "en");
    applyLanguage();
    assert.equal(language.value, "de");
    assert.equal(page.documentElement.lang, "de");

    browser("fr-CH", "it");
    applyLanguage();
    assert.equal(language.value, "en");
  });

  it("keeps a choice in the browser, and applies it at once", () => {
    browser("en-GB");
    applyLanguage();
    chooseLanguage("de");
    assert.equal(t("Save"), "Speichern");
    assert.equal(page.documentElement.lang, "de");

    applyLanguage();
    assert.equal(languageChoice.value, "de");

    chooseLanguage("system");
    assert.equal(language.value, "en");
    assert.equal(storage.size, 0);
  });

  it("ignores a stored value that is no language", () => {
    storage.set("mica:language", "fr");
    browser("de");
    applyLanguage();
    assert.equal(languageChoice.value, "system");
    assert.equal(language.value, "de");
  });

  it("formats dates and numbers for the language, in the region of the browser", () => {
    browser("de-DE", "en-US");
    applyLanguage();
    assert.equal(formatLocale.value, "de-DE");
    assert.equal(formatBytes(1536), "1,5 KB");
    assert.equal(relativeTime(new Date(Date.now() - 3 * 24 * 3600_000).toISOString()), "vor 3 Tagen");

    chooseLanguage("en");
    assert.equal(formatLocale.value, "en-US");
    assert.equal(formatBytes(1536), "1.5 KB");

    browser("de-CH");
    applyLanguage("en");
    assert.equal(formatLocale.value, "en-CH");
  });
});

describe("a text", () => {
  it("takes its values, and leaves a name without one for a slot", () => {
    assert.equal(t("Position {position} of {total}.", { position: 2, total: 5 }), "Position 2 of 5.");
    assert.equal(t("Commit {revision}."), "Commit {revision}.");
    assert.equal(t('Nothing matches "{text}".', { text: "{text}" }), 'Nothing matches "{text}".');
  });

  it("has a form for one and a form for more", () => {
    assert.equal(plural(1, "{count} file", "{count} files"), "1 file");
    assert.equal(plural(0, "{count} file", "{count} files"), "0 files");
    chooseLanguage("de");
    assert.equal(plural(1, "{count} file", "{count} files"), "1 Datei");
    assert.equal(plural(3, "{count} file", "{count} files"), "3 Dateien");
  });

  it("names a label and a list in the words of the language", () => {
    assert.equal(inSentence("Projects"), "projects");
    assert.equal(listOf(["A", "B", "C"]), "A, B and C");
    assert.equal(listOf(["A", "B"], "disjunction"), "A or B");
    chooseLanguage("de");
    assert.equal(inSentence("Projekte"), "Projekte");
    assert.equal(listOf(["A", "B", "C"]), "A, B und C");
  });
});

const names = (text: string): Set<string> => new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]!));
const GIT_WORDS = /\b(git|commit\w*|push\w*|branch\w*|repository|remote|checkout|HEAD)\b/i;

describe("the German texts", () => {
  const texts = Object.entries(german);

  it("hold only values that the English text has", () => {
    assert.deepEqual(texts.filter(([english, text]) => [...names(text)].some((name) => !names(english).has(name))), []);
  });

  it("have Swiss spelling and quotes, and no exclamation marks", () => {
    assert.deepEqual(texts.filter(([, text]) => text.trim() === "" || /[ß!"“”„]/.test(text)), []);
  });

  it("use a Git word only where the English text has one", () => {
    assert.deepEqual(texts.filter(([english, text]) => GIT_WORDS.test(text) && !GIT_WORDS.test(english)), []);
  });

  it("are all in use", () => {
    // The core names what the editor cannot show.
    const used = new Set<string>(READ_ONLY_TEXT_PARTS);
    for (const text of sourceFiles().flatMap((file) => [...file.code.flatMap(literalsOf), ...file.wordsTexts])) used.add(text);
    assert.deepEqual(Object.keys(german).filter((english) => !used.has(english)), []);
  });
});

/** Commands, file names and the brand: the same in each language. */
const SAME = new Set(["mica", "Mica", "npx mica start", "git push", ".gitignore", ".mdoc", "English", "Deutsch"]);
/** Names in the code that look like words: keys of the keyboard, GeoJSON, symbols and link attributes. */
const CODE = new Set([
  "Alt", "Backspace", "Control", "Enter", "Escape", "Meta", "Shift", "Tab", "Feature", "Point",
  "media folder", "noopener noreferrer", "pending edits", "preview page",
]);
/** Texts that are not for an editor: the console, and the report that goes to the person who gives support. */
const OTHER_READERS = new Set(["Failed to restore session"]);
const withoutReport = (code: string): string => code.replace(/function report\(\): string \{[\s\S]*?\n\}\n/, "");

const looksLikeText = (text: string): boolean => /^\p{Lu}\p{Ll}+( |$)/u.test(text) || (/\p{Ll}{2} \p{Ll}{2}/u.test(text) && !/[:[\]-]/.test(text));

describe("the source of the editor", () => {
  const files = sourceFiles().filter((file) => file.name !== "lib/german-messages.ts");

  it("has no text in a template outside t()", () => {
    assert.deepEqual(files.flatMap((file) => file.plain.filter((text) => !SAME.has(text)).map((text) => `${file.name}: ${text}`)), []);
  });

  it("has no text in its code that is not in German too", () => {
    const missing = files.flatMap((file) =>
      file.code
        .flatMap((code) => literalsOf(withoutReport(code)))
        .filter((text) => looksLikeText(text) && !(text in german) && ![SAME, CODE, OTHER_READERS].some((known) => known.has(text)) && !text.startsWith("Mica {…}"))
        .map((text) => `${file.name}: ${text}`),
    );
    assert.deepEqual(missing, []);
  });
});
