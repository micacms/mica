# 56. The editor speaks English and German

**Status:** Accepted

## Context

Many editors of a Mica website do not work in English. Mica keeps no accounts ([4](0004-sealed-sessions-and-no-state-about-people.md)), so the server cannot know the language of a person. The core, the runtime and the plugins write messages in English, and their readers are also agents, the CLI and the log.

## Decision

- The editor has its texts in English and German. It follows the languages of the browser, and a choice in the menu goes before them. The browser keeps the choice, as it keeps the appearance. No setting of the website or of the server changes the language.
- The English text in the code is the key of the translation. The German texts are one typed object in the bundle, so a missing one fails the typecheck. No library and no files to load: the editor needs values in a text and one plural form, and both languages use the same rule for it.
- The server speaks English only. The editor translates its messages at display, by their form, when an editor can cause them. A message that the table does not have stays English. The API has no language.
- The labels of the model, and a message that the model gives for a `pattern`, stay as the website's developer wrote them.
- Dates, numbers and the order of names follow the language, in the region of the browser.
- The report of the System page stays English: the person who gives support reads it.

## Consequences

- A change to an English text in the code changes the key: the typecheck then asks for its German.
- A new wording of a message in the core or the runtime makes the editor show it in English. `editor-ui/test/messages.test.ts` checks the messages of the field rules against the core.
- The pages that the server itself writes, such as the consent page for an app, and the marks in the live preview are in English.
- Both languages are in the bundle: the German texts add about 20 kB after compression.
- Change this decision when: a third language is necessary. Then load the texts of a language when it is chosen, and use `Intl.PluralRules`.
