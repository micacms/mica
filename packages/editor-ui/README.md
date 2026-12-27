# @micacms/editor-ui

> **Internal, not published.** `@micacms/editor` ships this build in its
> `dist/admin`, and the self-hosted image builds it from source.

The Mica editor SPA — the Vue administration UI, shipped as **built assets**
in `dist/` and served by a composing app (`@micacms/editor` locally,
`@micacms/self-hosted` behind OIDC). It is identity-neutral: everything it
renders is generated from the content model the server publishes, and whether
a sign-in exists at all is the server's `/api/auth/config` answer, not the
bundle's.

There is no OIDC client code, token handling or provider asset in here —
authentication is a server-side cookie the browser never inspects, and the
local editor's boundary tests grep this package's build to keep it that way.

## Languages

The editor speaks English and German. It follows the browser, or the choice
under **Language** in the menu, which the browser keeps in `localStorage`
(`mica:language`).

- A text in the code is English, inside `t("…")`. A count takes
  `plural(count, "{count} file", "{count} files")`, and a text with a link or
  another element in it takes `<Words>`. Write a whole sentence, never parts.
- Its German is in `src/lib/german.ts`, with the English text as the key. The
  typecheck fails for a text that has none, and `test/language.test.ts` finds a
  text outside `t()` and a German text that nothing uses.
- The core, the server and the spell check send English messages. The editor
  translates those that an editor can cause, in `src/lib/messages.ts`; the others
  stay English.
- A constant that is made once, such as a table of words, holds the English
  text (type `Text`), and the component calls `t()` when it shows it. Otherwise
  the text keeps the language of the first load.
