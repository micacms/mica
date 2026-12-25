/** The model entry point: `spellcheck()` in `plugins` of `defineSite`. It is plain data; the check itself is in `./server`. */

import type { Plugin } from "@micacms/core";

export interface SpellcheckOptions {
  /** The language of the texts that are not in a localized field. Default: `en`. */
  language?: string;
  /**
   * The dictionary package of each language but English, such as `{ de: "@cspell/dict-de-de" }`. Install the packages
   * beside this one. A text in a language that is not here is not checked. A package for `en` replaces the built-in one.
   */
  languages?: Record<string, string>;
  /** The collection with the words of the site: each entry has a text field `word`. Without it, the editor cannot add a word. */
  dictionary?: string;
  /**
   * The collections whose entries have names that are correct words, each with its text field: `{ places: "title" }`.
   * So the check does not mark the name of a place that the site has.
   */
  names?: Record<string, string>;
}

const LOCALE = /^[a-z]{2,3}(?:-[a-z0-9]+)*$/i;

export function spellcheck(options: SpellcheckOptions = {}): Plugin {
  const { language = "en", languages = {}, dictionary, names = {} } = options;
  for (const locale of [language, ...Object.keys(languages)]) {
    if (!LOCALE.test(locale)) throw new Error(`spellcheck(): "${locale}" is not a language, such as "de" or "de-ch".`);
  }
  if (!hasDictionary(language, languages)) {
    throw new Error(`spellcheck(): \`language\` is "${language}", but \`languages\` has no dictionary for it, such as { ${JSON.stringify(language)}: "@cspell/dict-…" }.`);
  }
  const collections = [...new Set([...(dictionary ? [dictionary] : []), ...Object.keys(names)])];
  return {
    name: "spellcheck",
    package: "@micacms/plugin-spellcheck",
    options: { language, languages, ...(dictionary ? { dictionary } : {}), ...(Object.keys(names).length > 0 ? { names } : {}) },
    ...(collections.length > 0 ? { collections } : {}),
  };
}

function hasDictionary(locale: string, languages: Record<string, string>): boolean {
  const base = locale.toLowerCase().split("-")[0]!;
  return base === "en" || Object.keys(languages).some((key) => [locale.toLowerCase(), base].includes(key.toLowerCase()));
}

export default spellcheck;
