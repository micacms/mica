# Changelog

Notable changes to Mica. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); the version numbers
follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Everything in this repository is released together and carries one version: the
published packages and the CMS image.

While the major version is `0`, a minor bump may break something. Read the
release note before upgrading.

## [0.22.0] — 2027-01-02

Mica has no plugins. Only one existed, the spell check, and the contract was not
ready for 1.0. A feature that many websites need becomes a part of Mica:
[decision record 67](https://github.com/micacms/mica/blob/main/docs/adr/0067-mica-has-no-plugins.md)
has the reasons.

An existing site without `plugins` in its model needs no change. Update all
`@micacms/*` packages and both images together.

### Breaking

- **Plugins are gone.** If your model has `plugins`, remove the key from
  `defineSite()`, and uninstall `@micacms/plugin-spellcheck` and its
  dictionaries. The entries of a collection with your own words can stay
  (`@micacms/core`).
- **`MICA_PLUGINS` and `MICA_PLUGIN_DIR` have no effect.** If you built an image
  of your own with plugins, use the normal image again (`@micacms/runtime`).
- **A media value is always a file of the media library.** The types
  `ExternalMediaValue` and `MediaValue` are gone: use `MediaFileValue`. Mica
  never wrote another value, so the content stays as it is (`@micacms/core`).

### Changed

- The editor does not check the spelling itself. The browser does, while you type
  (`@micacms/editor`).

### Fixed

- `mica preview push` no longer waits without an end when the Git host stops
  answering. After 2 minutes it looks if the templates arrived, tries once more,
  and then says what is wrong (`@micacms/astro`).

## [0.21.1] — 2027-01-01

Small fixes: images in the text editor, and messages that say what to do. The
[iPhone app](https://mica.build/app/) is now in public beta, with a version of
its own.

An existing site needs no change. Update all `@micacms/*` packages and both
images together. `mica check` can show a new warning about a heading without a
text. It is not an error.

### Changed

- The preview says what an entry still needs when a page cannot show its draft
  yet. In `astro dev`, `getSingleton` says which rule the draft breaks, in place
  of "has no content yet" (`@micacms/editor`, `@micacms/astro`).
- `mica check` warns about a heading without a text. It recognises content in the
  format of Mica 0.16, and names the upgrade guide one time in place of an error
  for each file (`@micacms/editor`).
- The guides for coding agents offer the iPhone app, which needs Mica 0.18 or
  newer. The upgrade guide covers an update to the newest version, and its script
  lists each file that it leaves beside an entry (`@micacms/astro`).

### Fixed

- After you add an image to a text, the cursor is below it. Before, the next
  letter replaced the image (`@micacms/editor`).
- A button of the text toolbar leaves the cursor in the text, so that the next key
  goes into the text (`@micacms/editor`).
- Discarding a new entry also removes its empty folder. Before, `mica check`
  reported the folder as an entry without its file (`@micacms/runtime`).
- The media folders and the chosen entries of a relation show more of their names
  in a narrow window. The button that replaces a file has a name for screen
  readers, and the messages about the dev server of the preview are also in
  German (`@micacms/editor`).
- A request for `/favicon.ico` gets Mica's icon (`@micacms/runtime`).

## [0.21.0] — 2027-01-01

It is easier to move an existing website to Mica. `mica import` handles more
Astro ids and images, and `mica check` names each text that the editor cannot
edit.

An existing site needs no change. Update all `@micacms/*` packages and both
images together. `mica check` can show new warnings about read-only texts. They
are not errors, and the texts are not new: the editor showed them read-only
before too.

### Added

- `mica check` names each text that the editor shows read-only, with the cause
  and its line. It also finds MDX components that go over several lines, and
  lines with `import` and `export` (`@micacms/editor`).
- `mica import` takes an ID or a field from a part of the Astro id, for example
  `--map blog.id=@id.last`. It finds images in `public/` and in the directory of
  `--images`, and removes the import lines of MDX (`@micacms/editor`).
- `renderRichText` and `<RichText>` have the option `headingIds`, which gives
  each heading an `id` as Astro does for Markdown (`@micacms/astro`).

### Changed

- **The page with the saved changes is Changes in the menu**, as in the iPhone
  app. Before, it was Publish. The button in a form that leads there is **Show
  changes**, and the button that publishes is still **Publish**
  (`@micacms/editor`).
- The editor keeps the title of a link and of an image. Before, a text with one
  was read-only (`@micacms/editor`).

### Fixed

- The live preview follows a value in the address of the page after Mica saved by
  itself. Before, a new entry showed its page only after you loaded the form
  again (`@micacms/editor`).
- `mica mcp` shows a configuration for agents with `npx @micacms/editor mcp`. With
  `npx mica mcp`, an agent that started before the installation got a different
  package from npm (`@micacms/editor`).
- The Changes page does not say that the website has everything while other work
  waits. With publishing off, the start of `mica start` says so. A start that
  fails shows the reason, not the sign-in page. The date field fits into a narrow
  column (`@micacms/editor`).

## [0.20.1] — 2026-12-31

Mica is a public beta, and the first hour with it is better: a new starter, a
setup that names the live preview, and an import that keeps your dates.

An existing site needs no change. Update all `@micacms/*` packages and both
images together. There is no 0.20.0 on npm: its release stopped at a test, when
Astro 7.5.6 came out.

**If you moved a website to Mica with `mica import`, look at the dates.** Astro
reads a date such as `Jul 08 2022` in the time zone of your computer. East of UTC,
the import of an earlier version stored the day before. Dates that were written
as `2022-07-08` are correct.

### Added

- **Mica is a public beta.** A patch version contains no breaking change. A minor
  version can contain one, and this file then names it with a guide.
  [Versions and support](https://mica.build/docs/versions/) has the rules.
- **A new starter** for `npm create astro`: a home page and pages from sections,
  posts with images and quotes in the text, a menu that follows the order in the
  editor, and a look of its own in light and dark.

### Changed

- `mica init` names the live preview, starts it with `npm run mica`, and writes
  the commands of the project's package manager: npm, pnpm, yarn or bun
  (`@micacms/editor`).
- The live preview hides Astro's toolbar, which covered the page beside the form
  (`@micacms/astro`).
- The setup guides for coding agents cover dates with a time, texts that are in
  the code, images without alt text, and curly quotes (`@micacms/astro`).

### Fixed

- The self-hosted live preview and `mica preview build` work with Astro 7.5.6:
  each page with an image from the content gave an error (`@micacms/astro`).
- `mica import` keeps the day of a date that Astro read in local time
  (`@micacms/editor`).
- `mica init` gives the posts an address, so that the live preview shows beside a
  post (`@micacms/editor`).

## [0.19.2] — 2026-12-31

The self-hosted live preview has no dev server any more. It starts in seconds,
needs less memory, and runs no `npm install` and no Vite on your server.

**Before you update a self-hosted live preview:** the website's CI must push the
templates with `mica preview push`. Without that job, the preview shows no page,
and the editor says that Mica has no templates yet.
[Previews](https://mica.build/docs/previews/) has the job. A site without a
self-hosted preview needs no change, and the local editor still uses
`astro dev`. Update all `@micacms/*` packages and both images together.

### Changed

- **The preview image makes pages only from the templates that CI pushes.** It
  waits for Mica's first sync, and takes the first templates by itself when they
  arrive (`ghcr.io/micacms/preview`).
- The editor says when there are no templates for the preview yet, in English and
  German (`@micacms/editor`).

### Removed

- The fallback to `astro dev` in the preview image. The volume for `/cache` and
  the variable `MICA_PREVIEW_SITE_PATH` have no use: remove them from your
  Compose file (`ghcr.io/micacms/preview`).

## [0.19.1] — 2026-12-30

In the live preview of this version, more of a page opens its field with a
click, and a click opens the field of the right entry.

An existing site needs no change, and no template needs an attribute for the
preview. Update all `@micacms/*` packages and both images together. A website
that pushes its templates for the preview gets the new marks with the next run
of that CI job.

### Changed

- **More values can be clicked in the live preview**: dates, numbers, options and
  tags, also in the props of a component, in a filtered list and in Vue
  components with `<script setup>`. Mica finds the field of such a value from the
  texts beside it in the same entry. What has no clear field cannot be clicked,
  and its field is in the form.
  [Previews](https://mica.build/docs/previews/) says what this includes
  (`@micacms/astro`).

### Fixed

- In the live preview, a click on a date, a number or an option no longer opens
  the field of a neighbour, such as for the first result of a search or a filter
  (`@micacms/astro`).

## [0.19.0] — 2026-12-30

This version brings a self-hosted live preview that needs no dev server, and an
Overview that starts with what needs you.

An existing site needs no change. Update all `@micacms/*` packages and both
images together. A self-hosted live preview goes on with `astro dev` until the
CI of the website pushes its templates.

### Added

- **A live preview from the templates of the website.** The CI of the website
  runs `mica preview push`. Mica fetches the templates, and the preview container
  makes the pages from them and the drafts. It then installs no packages, needs
  no network and starts in seconds. The website needs Astro 7.4 or newer.
  [Push the templates from CI](https://mica.build/docs/self-hosting/) has the CI
  job and what this preview cannot do (`@micacms/editor`, `@micacms/runtime`).
- **`mica preview build`** tests the same templates on your computer. It tries
  one page of each route and pushes nothing (`@micacms/editor`).
- **`hosts`, `integrations` and `model` for `micaPreview()`.** They set up the
  preview from the templates, such as the hosts from which a page can load
  something (`@micacms/astro`).

### Changed

- **The Overview starts with what needs you**: a conflict, a publication that is
  not on the website yet, or saved changes to publish. It also says when the
  published content changed last (`@micacms/editor`, `@micacms/runtime`).
- In the live preview, a rich text with changes has one outline around the whole
  text, and not one around each paragraph (`@micacms/astro`,
  `@micacms/editor`).

### Fixed

- The live preview also marks the texts of content files that code imports as
  JSON, such as the words of a filter. It keeps its marks on a website with
  Astro's `ClientRouter` (`@micacms/astro`).
- In the live preview, a section around several entries no longer opens a field
  of the first one, such as its ID (`@micacms/astro`, `@micacms/editor`).

## [0.18.1] — 2026-12-29

This version lets a website group its content in the editor's menu.

An existing site needs no change. Update all `@micacms/*` packages and the image
together: an image with an older version shows the menu without the groups.

### Added

- **Groups in the menu.** `groups` of `defineSite()` gives the menu headings and
  an order of your own, with collections and singletons in one group, such as
  `groups: [{ label: "Pages", items: ["homePage", "pages"] }]`. What is in no
  group comes last, below "Other". With groups, Media is below Publish. A site
  without `groups` keeps its menu (`@micacms/core`, `@micacms/editor`).

## [0.18.0] — 2026-12-28

This version brings an editor in English and German, icons in the menu, and new
entries directly from a field that names them.

An existing site needs no change in its model or its content. Update all
`@micacms/*` packages and the image together. The next build changes
`.mica/schema.json` one time: commit that file.

### Added

- **The editor speaks English and German.** It follows the language of the
  browser, and each person can choose one under Language at the end of the menu.
  The names of collections and fields stay as the model has them
  (`@micacms/editor`).
- **Icons in the menu.** A collection and a singleton can have an `icon`, such
  as `icon: "calendar"`. Blocks have the same, larger set of icons
  (`@micacms/core`, `@micacms/editor`).
- **A new entry from the field that names it.** "New" at the end of the list asks
  only what the entry needs, and then chooses it. The form that is open stays
  open (`@micacms/editor`).
- **`mica.json` in each build**, with `micaPreview()` in the Astro config. It
  holds the commit of the content, so you can see which published state the
  website shows. The file is public, and it holds no content
  (`@micacms/astro`).
- **`contentVersion` in `.mica/schema.json`**, the version of the content format.
  A Mica that writes another version opens the website read-only and gives the
  reason (`@micacms/core`, `@micacms/astro`).

### Fixed

- The comparison before Publish shows only the row that is new or gone, and not
  each row after it (`@micacms/editor`).
- Publish refuses the removal of an entry or a file that is still in use, also
  when another entry of the same collection cannot be read
  (`@micacms/runtime`).

## [0.17.0] — 2026-12-25

This version brings one media library for the whole site, pages and texts built
from blocks, and a first, experimental form of plugins with a spell check.

Four changes need work in an existing site. The guide
[Update a site from Mica 0.16 to 0.17](https://github.com/micacms/mica/blob/v0.17.0/packages/astro/setup/upgrade-0.17.md)
has the steps for you or your coding agent, and a script that changes the
content. Read Breaking before you upgrade. A site on a release candidate of
0.17 needs only the new version.

### Breaking

- **All media are in one library**, `media/` at the content root. A path has one
  form, `/media/…`, in fields and in rich text. A path from the folder of the
  entry (`media/…`) is refused. The address of a file to download can change
  with its path (`@micacms/core`, `@micacms/astro`).
- **A media value is one object** in the content: `{ "path": … }`, or
  `{ "path": …, "alt": … }` with the `alt` option. A plain path is refused
  (`@micacms/core`).
- **A media field on the website is always an object**: `{ src, alt }` for an
  image and `{ path, alt }` for another file, also without the `alt` option
  (`@micacms/astro`).
- **`coordinates()` is now `location()`**, and a place is stored as a GeoJSON
  Feature. `coordinatesOf(place)` gives its `latitude` and `longitude`
  (`@micacms/core`, `@micacms/astro`).
- **Renamed types**: `Coordinates` is `LocationValue`, and `MediaWithAlt` is
  `MediaFileValue` (`@micacms/core`).
- **The MCP tool `upload_media`** takes `folder` in place of `directory`
  (`@micacms/mcp`).
- **The self-hosted Mica needs more memory**: set `mem_limit: 768m` in your
  compose file. The previews of images also use up to 200 MB of the data volume
  for 5,000 photos.

### Added

- **Folders in the Media view.** Editors move, rename and replace files, and
  Mica corrects each page that uses them. Each folder shows a picture, each file
  shows where it is used, and a filter finds the files that nothing uses.
- **No duplicate files.** An upload of a file that is in the library already
  uses that file again.
- **A clear place for each new file.** It goes into the folder that is open, or
  into the folder of its entry when the library has a folder for that
  collection, and in all other cases directly into `media/`. The window to choose
  a file says which one.
- **Small previews of images** in the library, the picker and the forms, in
  place of the full photos. Mica makes them at the upload, and in the background
  for the images that are there already. They are not in Git.
- **`blocks()`: a page from blocks.** `blocks` of `defineSite()` defines each
  block one time with `block()`. Editors add, change, move, copy and remove them
  as cards, and the website gets typed items that `_block` tells apart.
- **Blocks in rich text**, with `richText({ blocks: ["quote"] })`. `<RichText>`
  from `@micacms/astro/components/RichText.astro` shows each block with a
  component of the website.
- **Plugins (experimental).** The model names the plugins of the site, and the
  System page shows their state. The self-hosted image loads only the packages
  that `MICA_PLUGINS` permits. The contract can change in a minor version.
- **A spell check (experimental)**, `@micacms/plugin-spellcheck`. The editor
  underlines the words that no dictionary has, and a click shows what can
  replace them. Names of entries and a collection of the site's own words count
  as known. It never stops a save or Publish.
- **An agent learns what is wrong with its draft.** `save_entry` and
  `save_singleton` answer with the `problems` that stop the publication, and with
  `warnings` for tags in a text that are not a block of the field
  (`@micacms/mcp`).

### Changed

- **`mica check`** checks blocks and media values, lists the plugins, and warns
  about a folder with more than 1,000 files.
- **`mica import`** writes the new forms of media and places, and copies media
  into the library. With `--flat`, it makes no folders there.
- **AI agents can read and write blocks** through MCP.
- **The rich text toolbar** shows icons of one style on all buttons.

### Fixed

- The live preview loads again by itself when its page opened while the website
  started again after a change of a template.
- A click on a paragraph in the live preview puts the cursor in that paragraph.
- A collection with a file type that this version does not know, in `accept` of
  a media field, is read-only in the editor and for agents.

### Security

- Newer versions of the dependencies, with Hono 4.13.26 or newer.

## [0.17.0-rc.3] — 2026-12-25

The third release candidate of 0.17, with what a trial on a small site showed. A
site on `0.17.0-rc.1` or `0.17.0-rc.2` needs only the new version, and its files
stay where they are. For a site on 0.16, read the notes of `0.17.0-rc.1` below
first, and use the guide
[Update a site from Mica 0.16 to 0.17](https://github.com/micacms/mica/blob/v0.17.0-rc.3/packages/astro/setup/upgrade-0.17.md).

On npm, the candidate has the tag `next`: name the exact version to install it.

### Added

- **A site can keep its media without folders.** The script for the update to
  0.17 and `mica import` have the option `--flat`, which puts all files directly
  into `media/` (`@micacms/astro`, `@micacms/editor`).
- **The window to choose a file says where new files go**, and puts them into the
  folder that is open.
- **The Media page shows a picture on each folder.**

### Changed

- **A new file goes directly into `media/`.** It goes into the folder that is
  open, or into the folder of its entry when the library has a folder for that
  collection. Mica makes no folders by month.
- **The list of things to check** names the block or the group of a field.
- **The rich text toolbar** shows icons of one style on all buttons, and the menu
  of the blocks shows each description in full.
- The spell check proposes each word once, with the capital letter of the marked
  word (`@micacms/plugin-spellcheck`).

### Fixed

- The live preview loads again by itself when its page opened while the website
  started again after a change of a template.
- The spell check marks a word such as "WhatsApp" as one word
  (`@micacms/plugin-spellcheck`).
- A new name of a file can have its extension: Mica does not add it twice.

## [0.17.0-rc.2] — 2026-12-25

The second release candidate of 0.17, with what a trial on a large site showed.
A site on `0.17.0-rc.1` needs only the new version. For a site on 0.16, read the
notes of `0.17.0-rc.1` below first, and use the guide
[Update a site from Mica 0.16 to 0.17](https://github.com/micacms/mica/blob/v0.17.0-rc.2/packages/astro/setup/upgrade-0.17.md).

On npm, the candidate has the tag `next`: name the exact version to install it.

### Added

- **An agent learns what is wrong with its draft.** `save_entry` and
  `save_singleton` answer with the `problems` that stop the publication, and with
  `warnings` for tags in a text that are not a block of the field
  (`@micacms/mcp`).
- **The spell check knows the names of the site.** The option
  `names: { places: "title" }` accepts the names of entries as known words
  (`@micacms/plugin-spellcheck`).

### Changed

- **The guide for the update to 0.17** names the code that the type check does
  not find, and shows blocks and plugins at the end. Its script gives files with
  the same bytes the shortest of their names (`@micacms/astro`).
- **The rich text toolbar** shows icons for the headings and the numbered list.

### Fixed

- The spell check does not propose the marked word itself
  (`@micacms/plugin-spellcheck`).

### Security

- Newer versions of the dependencies, with Hono 4.13.26 or newer.

## [0.17.0-rc.1] — 2026-12-25

A release candidate, to try 0.17 on a real site before the final version. It
brings one media library for the whole site, pages and texts built from blocks,
and a first, experimental form of plugins.

Four changes need work in an existing site. The guide
[Update a site from Mica 0.16 to 0.17](https://github.com/micacms/mica/blob/v0.17.0-rc.1/packages/astro/setup/upgrade-0.17.md)
has the steps for you or your coding agent, and a script that changes the
content. Read Breaking before you upgrade.

On npm, the candidate has the tag `next`: name the exact version to install it.

### Breaking

- **All media are in one library**, `media/` at the content root. A path has one
  form, `/media/…`, in fields and in rich text. A path from the folder of the
  entry (`media/…`) is refused. The address of a file to download can change
  with its path (`@micacms/core`, `@micacms/astro`).
- **A media value is one object** in the content: `{ "path": … }`, or
  `{ "path": …, "alt": … }` with the `alt` option. A plain path is refused
  (`@micacms/core`).
- **A media field on the website is always an object**: `{ src, alt }` for an
  image and `{ path, alt }` for another file, also without the `alt` option
  (`@micacms/astro`).
- **`coordinates()` is now `location()`**, and a place is stored as a GeoJSON
  Feature. `coordinatesOf(place)` gives its `latitude` and `longitude`
  (`@micacms/core`, `@micacms/astro`).
- **Renamed types**: `Coordinates` is `LocationValue`, and `MediaWithAlt` is
  `MediaFileValue` (`@micacms/core`).
- **The MCP tool `upload_media`** takes `folder` in place of `directory`
  (`@micacms/mcp`).
- **The self-hosted Mica needs more memory**: set `mem_limit: 768m` in your
  compose file. The previews of images also use up to 200 MB of the data volume
  for 5,000 photos.

### Added

- **Folders in the Media view.** Editors move, rename and replace files, and
  Mica corrects each page that uses them. Each file shows where it is used, and
  a filter finds the files that nothing uses.
- **No duplicate files.** An upload of a file that is in the library already
  uses that file again. Mica chooses the folder of a new file, so that a folder
  stays small.
- **Small previews of images** in the library, the picker and the forms, in
  place of the full photos. Mica makes them at the upload, and in the background
  for the images that are there already. They are not in Git.
- **`blocks()`: a page from blocks.** `blocks` of `defineSite()` defines each
  block one time with `block()`. Editors add, change, move, copy and remove them
  as cards, and the website gets typed items that `_block` tells apart.
- **Blocks in rich text**, with `richText({ blocks: ["quote"] })`. `<RichText>`
  from `@micacms/astro/components/RichText.astro` shows each block with a
  component of the website.
- **Plugins (experimental).** The model names the plugins of the site, and the
  System page shows their state. The self-hosted image loads only the packages
  that `MICA_PLUGINS` permits. The contract can change in a minor version.
- **A spell check (experimental)**, `@micacms/plugin-spellcheck`. The editor
  underlines the words that no dictionary has, and a click shows what can
  replace them. It never stops a save or Publish.

### Changed

- **`mica check`** checks blocks and media values, lists the plugins, and warns
  about a folder with more than 1,000 files.
- **`mica import`** writes the new forms of media and places, and copies media
  into the library.
- **AI agents can read and write blocks** through MCP.

### Fixed

- A collection with a file type that this version does not know, in `accept` of
  a media field, is read-only in the editor and for agents.
- A click on a paragraph in the live preview puts the cursor in that paragraph.

## [0.16.4] — 2026-12-07

This version lets editors sort, filter and choose the columns of a list, and
makes more views fast on large sites.

### Added

- **Sort, filter and choose columns in a list.** Select a column's header to
  sort by it: a second click sorts the other way, a third goes back to the
  model's order. **Columns** shows or hides columns, and a filter shows the
  entries with one value of a select, yes/no, relation or date (by year)
  column. The browser keeps each editor's columns and order for each
  collection; the filters are in the address. A collection in manual order
  can change its order only without a sort, search or filter.
- **`listed: "optional"`** offers a column that is hidden until an editor adds
  it. `listed: true` fields stay the default columns, and `defaultSort` the
  default order. A list item also sends the values of the optional columns.

### Changed

- **The media library and the media picker show 60 files on a page**, so the
  browser loads only the images of that page. The library keeps the page in
  the address and orders its files by folder.
- **The dashboard counts the media files** and no longer shows their total
  size: it reads no file sizes.
- **The System page of the self-hosted editor shows the free space of the data
  volume** in place of the size of the clone, which took seconds to measure on
  a large clone.
- **The list of changes runs `git status` once**, not twice.

### Breaking

- `@micacms/core`: `listedFields` returns only the `listed: true` fields; the
  new `optionalListedFields` returns the optional ones. `BaseFieldOptions.listed`
  is `boolean | "optional"`. An older Mica shows an optional column as a
  listed one.
- The admin API (internal): the repository description has `volume`
  (`{ freeBytes, totalBytes }` or `null`) in place of `cloneBytes`, and the
  dashboard overview's `media` is `{ files }`.

## [0.16.3] — 2026-12-06

This version makes Mica faster on large sites, with collections of more than
1,000 entries and many open forms.

### Changed

- **A long list shows 50 entries on a page.** The page and the search stay in
  the address, so the way back from an entry shows the same entries. A
  collection in manual order still shows all its entries, so that each one can
  move.
- **Lists are lighter.** A list sends only the ID, the title, the listed
  fields, the fields of the page's address and the missing translations. A
  list of 1,482 entries is 241 KB instead of 1.25 MB. Search still finds the
  text in every value: the server searches, after a short pause in typing.
- **A save in `astro dev` reads only what it changed.** The loader reads and
  parses only the changed entries, not the whole collection, and gives the
  entries that move in the order their new `_mica.position`. A new, deleted or
  renamed entry, a media file or the order file still reads the whole
  collection. `LoaderContext.store` has an optional `delete`, which Astro's
  store provides.
- **The preview unloads its page** while it is folded away, or while its tab
  stays hidden for 30 seconds, and loads it again when you show it. With many
  forms open, a save no longer makes the website render every page again.

## [0.16.2] — 2026-11-10

This version fixes the sign-in of the self-hosted editor behind a reverse proxy.

### Fixed

- **Sign-in behind a proxy that ends TLS**, such as Traefik, Caddy or nginx.
  The token request now repeats the redirect URI of `MICA_PUBLIC_URL`, not the
  `http://` address of the forwarded request, so a provider such as Pocket ID
  no longer refuses the code with `invalid_grant`.

## [0.16.1] — 2026-10-30

This version makes the state of an entry and of the preview clearer, and moves
Mica to mica.build. It also fixes some bugs.

### Changed

- **One status for an entry or settings.** Its colour and word say whether
  the work is saved: grey while it saves, green when it is saved, yellow when
  a field needs a check, and red when the save failed. Its dot says whether
  there is something to publish, and a warning sign says that it cannot be
  published yet. Select it for when it was saved, what stops its publication,
  and "Discard changes". The editor no longer says "Published" for an entry.
- **The preview status** in the menu opens its details in the same way: why
  the preview starts, stopped or is missing and what to do, and, while it is
  live, its address and "Open in a new tab". "Preview off" is now "No preview".
- **When Mica stops** or cannot be reached, an open editor tab shows a cover
  that says so, and continues by itself when Mica is back.
- **The Publish page warns** about saved content that `.gitignore` hides from
  every publication, and names the paths for the developer. The change status
  of the API gives them as `ignored`.
- **mica.build.** The website and the documentation moved to mica.build. The
  CLI, the setup guides, the package homepages and Help for editors point
  there, and the editor shows the mica wordmark. The self-hosted editor
  commits as "Mica" in place of "Mica CMS".

### Fixed

- An upload into an entry's media folder while the form is open no longer
  makes the next save a conflict.
- `mica check` no longer gives a raw HTML warning for a `<` with a backslash
  before it, such as `\<tag>`.

## [0.16.0] — 2026-10-27

This version adds localization (i18n). One entry holds the text of each
language of a multilingual website, and the editor shows one language at a
time. Editors and agents can find what still needs a translation.

### Added

- **Localized fields.** A site declares its `locales`, `defaultLocale` and
  `fallback`, with the names of Astro's `i18n`. A field with `localized: true`
  stores a value for each locale in the same entry, and rich text has one file
  for each locale, such as `body.de.mdoc`. `required` applies to the default
  locale, and a missing translation never stops Save or Publish (ADR 42).
- **`localize(site, name, data, locale)`** in `@micacms/astro` gives an entry
  or a singleton in one locale. A missing value falls back to `fallback`, then
  to the default locale. `localized: { fallback: false }` keeps it empty.
- **The locale in a page's URL.** A `url` can name `{locale}`, such as
  `/{locale}/news/{id}`, with `prefixDefaultLocale` as in Astro. The preview,
  "Open on website" and the URL under the ID field show the page of the form's
  language, and the live preview's page changes the form's language. A
  localized `id()` must be unique in each locale: `mica check` and Publish
  report a duplicate (ADR 43).
- **A language switcher** in the header of a form, with the number of missing
  translations of each language. A button beside each localized field shows
  its other languages, can use one of them, and marks a missing translation.
- **Find missing translations.** The list of a collection shows the missing
  translations of each entry, and a filter shows the entries that miss one
  language. The Overview lists them for each language. The MCP tool
  `list_entries` gives `missingTranslations` and takes `missing`, and
  `mica check` lists them as information.
- **`localesOf(site, name, data)`** in `@micacms/astro` gives the locales that
  an entry has its own text in, for `getStaticPaths`, lists, the sitemap and
  `hreflang` (ADR 44).
- **Links in rich text** can get the address in the page's locale, with the
  `link` option of `renderRichText`.

### Changed

- The header of a form is tidier: the status is below the title, and the
  entry's folder is below the form.
- A model with locales needs this version of Mica. Upgrade `@micacms/editor`
  and the image together with `@micacms/astro`. A site without locales writes
  the same `.mica/schema.json` as before.

## [0.15.0] — 2026-10-26

This version calls an entry's identity its ID, and the address of its page its
URL. A URL can have more parts, such as `/{activity}/{id}`. It also fixes an issue with thousands of changes on the Publish page, a busy port for
the preview, and relations to one entry.

### Breaking

- **`slug()` is now `id()`.** An entry's identity is its ID: one part, the name
  of its folder, and what a relation stores. In the model, change `slug()` to
  `id()`, and `{slug}` in a `url` to `{id}`. The content files stay as they are,
  unless you also rename the key of the field. `related()` and `relatedAll()`
  take IDs. The names in `@micacms/core` follow: `idField`, `toId`,
  `isValidId`, `IdField`, and `id` in `ContentEntry` and the other types
  (ADR 41).
- **The admin HTTP API and the MCP tools say `id`** in place of `slug`, such as
  `get_entry({ collection, id })` and `reorder_entries({ ids })`.

### Added

- **A URL with more parts.** A collection's `url` can name other fields beside
  `{id}`, such as `/{activity}/{id}`: a select or a relation to one entry, or a
  date without a time, each as a whole part of the path. The editor links to
  such a page with the entry's saved values, and the preview finds the entry of
  the page.
- **The page's URL in the editor**, under the ID field, in the list of a
  collection and in the relation pickers. Change ID names the old and the new
  URL of the page.
- **Change for a relation to one entry.** The field shows the chosen entry with
  Edit, Change and Remove. Change opens a dialog to find another entry. A row of
  a list can take its title from a relation.

### Changed

- `@micacms/astro` no longer has the peer dependency `@astrojs/compiler-rs`.
  The preview takes the parser that the site's Astro brings, and checks at the
  start that it places the fields right. With Astro 7.0 to 7.2, dates, numbers
  and options in the preview cannot be clicked, and the dev server says so.

### Fixed

- **The Publish page with thousands of changes** no longer gets "Too many
  requests". It loads a comparison when its row comes near the screen, in
  batches.
- **`mica start --preview` with a busy port** reads the address that
  `astro dev` prints, so the preview no longer shows another website or waits
  for ever. A preview whose address Mica cannot confirm shows "Preview not
  confirmed", with the reason.
- The preview no longer stays "starting" when the home page takes more than a
  second to render.
- The list of a relation field is no longer cut off in a list row or a group.

## [0.14.0] — 2026-10-25

This version names the website in the editor, says how its preview is, and
shows what went wrong, without a shell on the server.

### Added

- **The website's name.** `defineSite({ label })` names the website for its
  editors, with 60 characters at most. The top of the editor's menu shows it,
  with the address of the published website from `MICA_SITE_URL`, and a click
  on it opens the Overview. An older Mica ignores the label.
- **The state of the preview** at the top of the menu: Preview live, starting,
  stopped or off. While it is live, a click opens it. A form with a page says
  why the page is not there yet.
- **Recent problems on the System page.** It lists the last warnings and
  errors since Mica started, kept in memory only, with email addresses hidden,
  and a Preview section with the state of the preview and its last lines.
  "Copy report" adds them.
- **The preview image reports its state** on port 4380 inside the network, so
  that the self-hosted editor knows when the preview copies, installs, starts
  or failed, and why. An image of your own does not need it.
- **Ready to run on demand.** Before the self-hosted Mica stops, it tries once
  more to push a publication that waits, and after a start of both, the
  preview waits for Mica's first sync (ADR 39).

### Changed

- The whole first cell of an entry list opens the entry.

### Fixed

- The local editor reads `MICA_SITE_URL`, as the docs say.
- The local editor keeps its preview when a second dev server of the same
  content root stops.

## [0.13.0] — 2026-10-24

This version adds the live preview: the real page of the website beside the
form, with the drafts in it, in the local and in the self-hosted editor. The
editor also saves by itself.

### Added

- **The live preview.** The editor shows the page of an entry beside its form,
  with the drafts in it, about a second after you stop typing. A click on a
  text, a paragraph, an image, a date or an option in the page opens its field,
  and a related entry, such as the author of an article, opens over the current
  form. Unpublished changes have an outline. Add `micaPreview()` from
  `@micacms/astro/preview` to `astro.config`; the templates do not change.
- **`mica start --preview`** starts the editor and the website's
  `astro dev` with one command, also on Windows. The dev server stops with the
  editor.
- **The live preview in the self-hosted editor.** The image
  `ghcr.io/micacms/preview` runs the website's dev server on the drafts of
  Mica's clone, in a container of its own. Mica lets only signed-in editors in,
  on the name `preview.<the editor's name>`. `MICA_PREVIEW_UPSTREAM` turns it
  on. See "Add the live preview" in the self-hosting guide.
- **The editor saves by itself:** after a short pause in typing, when you leave
  a field, and when a form closes. A new entry has a Create button. A new URL
  waits for Change URL, which can also update the links in other entries.

### Changed

- `@micacms/astro` has a new peer dependency, `@astrojs/compiler-rs`, which
  Astro 7 installs. The preview uses it to find dates, numbers and options in
  the templates.
- The sidebar and the page header stay in place while the page scrolls.
  Settings show their description below the title.
- The editor's Content-Security-Policy allows frames from the origins of the
  live preview, and from no other.

### Fixed

- The local editor finds the dev server also when Astro takes another port,
  with `micaPreview()`. The dev server deletes its note for the editor also on
  Ctrl+C.
- A content root that cannot be written, such as the one of the self-hosted
  preview, gets a warning for the index of a reference set, and the site builds.

## [0.12.0] — 2026-10-19

This version adds no features. It tightens sign-in, makes failures clear, and
tests much more: Windows, macOS and Node.js 26, the packed packages in a new
Astro project, and the local editor in a browser.

### Breaking

- **A domain rule with Google needs the Workspace domain.** With
  `MICA_ADMIT_DOMAINS` and Google, the account's `hd` claim must be an admitted
  domain. A personal Google account with a company address is no longer
  admitted: add it to `MICA_ADMIT_EMAILS`. Put the primary domain of your
  Workspace in `MICA_ADMIT_DOMAINS`. Editors who sign in with Google through a
  domain rule must sign in again after the upgrade.

### Changed

- **The consent page for an agent** accepts Allow only one second after it
  opens, so that a click hidden behind a pop-up window cannot allow an agent.
  The check of a client document refuses more private IPv6 ranges, and a
  loopback redirect address must not have a fragment or a user name.
- **A broken entry file no longer hides its collection.** The list shows the
  other entries and names each file that Mica cannot read.
- **A full or read-only disk** gives a clear message that asks the person who
  runs Mica to act, and an error in the log, also for an MCP tool.
- **A server failure shows its reference** in the editor, which the log names
  too.
- The page "Versions and support" on micacms.com states what semantic
  versioning covers from 1.0, and which versions Mica supports.

### Fixed

- **Windows:** the content root can be given in any spelling, such as
  `D:/site/content`.

## 0.x — 2026-08-14 to 2026-10-18

The 0.x releases built Mica up to 0.11.0. Mica is experimental and not ready for
production. The notes of each 0.x release are in the
[GitHub releases](https://github.com/micacms/mica/releases). At 0.11.0, Mica has:

- **The model and the website.** A content model in TypeScript, with
  collections, singletons and field kinds for text, rich text (Markdoc), media,
  relations, tags and places on a map. `@micacms/astro` turns the model into
  Astro collections with types, Astro images and helpers, and writes
  `.mica/schema.json` for the editor.
- **Two editors.** The local editor (`npx @micacms/editor start`) has no sign-in
  and listens only on loopback. The self-hosted editor is the image
  `ghcr.io/micacms/mica`, behind any OpenID Connect provider.
- **Drafts and Publish.** A save is an uncommitted file in a Git working tree.
  Publish makes one commit of the changes that the editor chooses, and pushes it
  over HTTPS. The self-hosted Mica keeps its own clone, syncs it, and shows a
  conflict when a draft and the website changed the same entry.
- **Content in Git.** JSON, Markdoc and media files, with no database and no
  content API. Media can be in Git LFS, and the content can be in a Git
  submodule. Reference data links entries to items that Mica does not edit.
- **Agents.** An MCP server in both editors. Agents save drafts, and publish
  only when the operator allows it.
- **Tools.** `mica check`, `mica init`, `mica import` and a starter template.

The design decisions are in [docs/adr/](./docs/adr/README.md).
