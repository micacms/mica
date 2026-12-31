# Accessibility

The accessibility target of the Mica editor, what checks it, and the known gaps.
Read this before you change a view of the editor. Update it when a change adds
or closes a gap.

This is about the editor only. A website has its own templates, so its
accessibility is the work of its owner. `@micacms/astro` renders rich text as
plain HTML: headings, paragraphs, lists, quotes, links, tables with a header
row, and images with their alt text.

## The target

The editor aims to conform to [WCAG 2.2](https://www.w3.org/TR/WCAG22/) at
level AA. It has had no independent audit, so do not claim conformance.

## The automated checks

`tests/browser/accessibility.spec.ts` runs
[axe](https://github.com/dequelabs/axe-core) with the WCAG 2.2 A and AA rules,
one time in light mode and one time in dark mode, on:

- the sign-in page, Overview, a collection, an entry, an entry with one
  relation, a singleton, Media, Publish and System;
- the open relation picker, its dialog for a new entry, the Change dialog of a
  relation, and the link dialog of rich text.

A serious or critical finding fails the test. The test also checks that Escape
closes the two relation dialogs, and that the focus goes back to the control
that opened them. It runs in `.github/workflows/image.yml`, in Chromium. Add a
new view or dialog to the test in the same pull request.

axe finds only a part of the problems. It does not replace a test with people
who use assistive technology.

## The rules for a view

- Each form field has a visible label.
- Each control has a visible keyboard focus. An icon button has a name for
  screen readers and a tooltip.
- A field that a person cannot change stays readable and can get the focus.
- Colour is never the only sign of a difference.
- Each page has its own title. After a move to another page, the focus goes to
  the page heading, and a live region says the title.
- After the sign-in, "Skip to the content" is the first link on each page.
- The menu on a small screen opens and closes with the keyboard, and Escape
  closes it.
- The editor follows the light or dark mode of the system, or the choice under
  **Appearance** in the menu. The browser keeps the choice.
- The editor follows the language of the browser, English or German, or the
  choice under **Language** in the menu
  ([decision record 56](adr/0056-the-language-of-the-editor.md)).
- Each list that a person can put in order works in the same way: drag the
  handle, or press Space on the handle and use the arrow keys, or use the arrow
  buttons for one step.
- The Publish page has the words **Before** and **After** above each changed
  value.
- An error interrupts a screen reader (`role="alert"`). Other messages wait
  (`role="status"`).

## Known gaps

- There is no independent audit, and no test with people who use a screen
  reader.
- The automated checks use Chromium only. Drag and drop is not tested in other
  browsers.
- In the German editor, some texts are still in English: a message that has no
  translation yet, the pages that the server writes, such as the consent page
  for an agent, and the marks in the live preview.
- An image preview has no description. The file name beside it names the file,
  but a screen reader does not say what the picture shows.

## Problems from users

People report a problem as an [issue on GitHub](https://github.com/micacms/mica/issues).
Ask for the page, what they did, what happened, the browser, and the assistive
technology.
