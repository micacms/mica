# @micacms/plugin-spellcheck

> **Experimental.** The plugin contract of Mica can change in a minor version.

A spell check for the [Mica](https://mica.build) editor, with [cspell](https://cspell.org). After each save, the
editor shows the words that no dictionary has, and what can replace them. The check never stops a save or Publish.
It runs in the Mica process, calls no host and reads no environment variable.

## Add it to a site

Install the package in the project, with the dictionary of each language but English:

```sh
npm install @micacms/plugin-spellcheck @cspell/dict-de-de
```

Name it in the content model, `src/mica.ts`:

```ts
import { collection, defineSite, id, text } from "@micacms/core";
import spellcheck from "@micacms/plugin-spellcheck";

export const site = defineSite({
  plugins: [spellcheck({ language: "de", languages: { de: "@cspell/dict-de-de" }, dictionary: "glossary" })],
  collections: {
    glossary: collection({
      label: "Dictionary",
      labelSingular: "Word",
      fields: { word: text({ label: "Word", required: true }), id: id({ from: "word" }) },
    }),
    // …
  },
});
```

| Option | Effect |
| --- | --- |
| `language` | The language of the texts that are not in a localized field. Default: `en`. |
| `languages` | The dictionary package of each language but English. A text in another language is not checked. |
| `dictionary` | The collection with the words of the site. Each entry needs a text field `word`. With it, the editor shows **Add to the dictionary**, which saves the word as a draft. |
| `names` | The collections whose entries have names that are correct words, each with its text field: `{ places: "title" }`. The check then does not mark the name of a place that the site has. |

The self-hosted image needs the packages in its plugin folder, and permission in `MICA_PLUGINS`. See
[Plugins](https://mica.build/docs/plugins/).

## What it checks

The `text()`, `textarea()` and `richText()` fields, nested ones too. A localized field is checked in each of its
languages. It leaves out hidden fields, code, web addresses, email addresses and words of fewer than 4 letters.

## Memory and licenses

- A dictionary loads at the first text in its language, and stays in memory. One takes about 150 MB. Give the
  container enough memory for the languages of the site.
- Each dictionary package has its own license. `@cspell/dict-de-de` is LGPL-3.0, and `@cspell/dict-it-it` is
  GPL-3.0. English is built in: the dictionary is MIT, and the list of common mistakes is CC BY-SA 4.0.
