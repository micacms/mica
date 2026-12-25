/**
 * The server entry point: the `issues` hook with cspell. It calls no host and
 * reads no variable. Each language has its own settings, and a dictionary loads
 * at the first text in its language: one takes about 150 MB of memory.
 */

import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";

import type { PluginDeclaration, PluginIssue, PluginIssuesHook, PluginIssuesRequest } from "@micacms/core";
import { spellCheckDocument, type CSpellUserSettings } from "cspell-lib";

export const declaration: PluginDeclaration = { name: "spellcheck", hosts: [], env: [], provides: ["issues"] };

const ENGLISH = "@cspell/dict-en_us";
/** Common mistakes with their correction, so that "grat" gives "great" before "ghat". */
const ENGLISH_MISTAKES = { package: "@cspell/dict-en-common-misspellings", dictionary: "en-common-misspellings" };
/** An address is not a word: cspell knows these patterns only with its default settings, which have many more dictionaries. */
const NOT_WORDS = ["/\\b(?:https?|mailto|tel):\\S+/g", "/\\bwww\\.\\S+/g", "/[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+/g", "/\\b[\\w-]+(?:\\.[\\w-]+)*\\.[a-z]{2,}\\b/g"];

/** More are proposed by cspell, because some differ only in their capital letters. */
const MAX_SUGGESTIONS = 3;

interface Options {
  language: string;
  languages: Record<string, string>;
  dictionary?: string;
  names?: Record<string, string>;
}

export const issues: PluginIssuesHook = async (request) => {
  const options = request.options as unknown as Options;
  const words = [...siteWords(request, options.dictionary), ...siteNames(request, options.names)];
  const found: PluginIssue[] = [];
  for (const { path, text, locale = options.language } of request.texts) {
    const dictionary = dictionaryOf(locale, options.languages);
    if (!dictionary) continue;
    const result = await spellCheckDocument(
      { uri: "mem:///text.txt", text, languageId: "plaintext", locale },
      { generateSuggestions: true, numSuggestions: 2 * MAX_SUGGESTIONS, noConfigSearch: true },
      { ...(await settingsOf(dictionary)), language: locale, words },
    );
    const problem = result.errors?.[0];
    if (problem) throw problem;
    let checked = 0;
    for (const issue of result.issues) {
      const range = wordAround(text, issue.offset, issue.offset + issue.text.length);
      // Another part of the same word.
      if (range.start < checked) continue;
      checked = range.end;
      const word = text.slice(range.start, range.end);
      found.push({
        path,
        range,
        message: "This word is not in the dictionary.",
        // What can replace a part cannot replace the word.
        suggestions: word === issue.text ? suggestionsFor(word, issue.suggestions ?? []) : [],
        ...(options.dictionary ? { add: { label: "Add to the dictionary", collection: options.dictionary, data: { word } } } : {}),
      });
    }
  }
  return found;
};

/** The whole word around a part of it: cspell reads "WhatsApp" as "Whats" and "App", as in program code. */
function wordAround(text: string, start: number, end: number): { start: number; end: number } {
  return {
    start: start - /[\p{L}\p{M}]*$/u.exec(text.slice(0, start))![0].length,
    end: end + /^[\p{L}\p{M}]*/u.exec(text.slice(end))![0].length,
  };
}

/** What can replace a word: with its capital letter, each word once, and not the word itself, which cspell can propose from another form of it. */
function suggestionsFor(word: string, proposed: readonly string[]): string[] {
  const capital = /^\p{Lu}/u.test(word);
  const found = new Map<string, string>();
  for (const one of proposed) {
    const key = one.toLowerCase();
    const suggestion = capital && one === key ? one.charAt(0).toUpperCase() + one.slice(1) : one;
    if (suggestion !== word && !found.has(key)) found.set(key, suggestion);
  }
  return [...found.values()].slice(0, MAX_SUGGESTIONS);
}

/** The words that the site's editors added. An entry can hold a name of two words: each one counts. */
function siteWords({ collections }: PluginIssuesRequest, dictionary: string | undefined): string[] {
  const entries = dictionary ? (collections[dictionary] ?? []) : [];
  return entries.flatMap(({ data }) => (typeof data["word"] === "string" ? data["word"].split(/\s+/).filter(Boolean) : []));
}

/** The words in the names of the site's entries, in all languages of a localized field. */
function siteNames({ collections }: PluginIssuesRequest, names: Record<string, string> = {}): string[] {
  const texts = Object.entries(names).flatMap(([collection, field]) =>
    (collections[collection] ?? []).flatMap(({ data }) => {
      const value = data[field];
      return value !== null && typeof value === "object" ? Object.values(value) : [value];
    }),
  );
  return [...new Set(texts.flatMap((text) => (typeof text === "string" ? (text.match(/[\p{L}\p{M}]+/gu) ?? []) : [])))];
}

/** The dictionary package of a language: its own, else that of the language without a region. Null: the text is not checked. */
function dictionaryOf(locale: string, languages: Record<string, string>): string | null {
  const packages = new Map(Object.entries(languages).map(([key, name]) => [key.toLowerCase(), name]));
  const key = locale.toLowerCase();
  const base = key.split("-")[0]!;
  return packages.get(key) ?? packages.get(base) ?? (base === "en" ? ENGLISH : null);
}

const loaded = new Map<string, Promise<CSpellUserSettings>>();

function settingsOf(dictionary: string): Promise<CSpellUserSettings> {
  let settings = loaded.get(dictionary);
  if (!settings) {
    settings = readSettings(dictionary);
    loaded.set(dictionary, settings);
    // A package that is installed later must not need a restart.
    settings.catch(() => loaded.delete(dictionary));
  }
  return settings;
}

async function readSettings(dictionary: string): Promise<CSpellUserSettings> {
  const file = resolveSettings(dictionary);
  const { dictionaryDefinitions = [] } = JSON.parse(await readFile(file, "utf8")) as CSpellUserSettings;
  const mistakes = dictionary === ENGLISH ? [ENGLISH_MISTAKES] : [];
  return {
    loadDefaultConfiguration: false,
    import: [file, ...mistakes.map((list) => resolveSettings(list.package))],
    // By name: a dictionary turns itself on only for its own locales, and `de-ch` would then have no word at all.
    dictionaries: [...dictionaryDefinitions.map((definition) => definition.name), ...mistakes.map((list) => list.dictionary)],
    ignoreRegExpList: NOT_WORDS,
  };
}

/** Beside this package, as in the image's plugin folder, or in the project that Mica runs in. */
function resolveSettings(dictionary: string): string {
  for (const from of [import.meta.url, join(process.cwd(), "package.json")]) {
    try {
      return createRequire(from).resolve(`${dictionary}/cspell-ext.json`);
    } catch {
      // The next place.
    }
  }
  throw new Error(`The dictionary ${dictionary} is not installed. Install it beside @micacms/plugin-spellcheck.`);
}
