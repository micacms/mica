# Change Log - @micacms/astro

This log was last generated on Sat, 02 Jan 2027 16:51:36 GMT and should not be manually modified.

## 0.22.0
Sat, 02 Jan 2027 16:51:36 GMT

### Patches

- `mica preview push` no longer waits without an end when the Git host stops answering: after 2 minutes it looks if the templates arrived, tries once more, and then says what is wrong.

### Updates

- The tests remove their temporary folders.
- The upgrade guide does not name plugins.

## 0.21.1
Fri, 01 Jan 2027 22:51:35 GMT

### Patches

- The setup and upgrade guides say that the iPhone app is in public beta and needs Mica 0.18 or newer.
- In `astro dev`, `getSingleton` says which rule a draft breaks, in place of "has no content yet".
- The upgrade script lists each file that it leaves beside an entry, and the guide covers an update to the newest version.
- The setup and upgrade guides offer the iPhone app.

## 0.21.0
Fri, 01 Jan 2027 08:01:46 GMT

### Minor changes

- `renderRichText` and `<RichText>` have the option `headingIds`, which gives each heading an `id` as Astro does for Markdown.

### Updates

- The upgrade guide uses the name of the new example website.
- The setup reference says when `npx mica` is not Mica.

## 0.20.1
Thu, 31 Dec 2026 16:08:34 GMT

### Patches

- The self-hosted live preview and `mica preview build` work with Astro 7.5.6, which changed how it notes the images of the content: each page with an image gave an error.

## 0.20.0
Thu, 31 Dec 2026 15:11:30 GMT

### Minor changes

- Mica is a public beta: a patch version contains no breaking change, and the changelog names each one in a minor version. The package has the keywords of Astro's integrations directory.

### Patches

- The live preview hides Astro's toolbar, which covered the page beside the form. The setup guides cover dates with a time, texts in the code, images without alt text and curly quotes.

## 0.19.2
Wed, 30 Dec 2026 23:01:43 GMT

_Version update only_

## 0.19.1
Wed, 30 Dec 2026 22:16:49 GMT

### Patches

- The live preview finds the field of a date, a number, an option or a tag from the texts beside it in the same entry: more values can be clicked, also in Vue components, and a click no longer opens the field of a neighbour. Websites change nothing.

## 0.19.0
Wed, 30 Dec 2026 15:25:51 GMT

### Minor changes

- `micaPreview()` takes the options `hosts`, `integrations` and `model` for `mica preview`, which builds the templates of the website (Astro 7.4 or newer) for a preview without a dev server.

### Patches

- The live preview also marks the texts of content files that code imports as JSON, such as the words of a filter, and it keeps its marks on a website with Astro's `ClientRouter`.
- The live preview no longer frames a whole section for the ID or another field of the first entry in it: a section around several entries opens a field only of the page's own entry.
- In the live preview, each field has one outline: a rich text with unpublished changes has it around the whole text, not around each changed paragraph.

## 0.18.1
Tue, 29 Dec 2026 07:32:03 GMT

### Updates

- The setup guide describes the groups of the editor's menu.

## 0.18.0
Mon, 28 Dec 2026 10:17:12 GMT

### Minor changes

- `micaPreview()` writes `mica.json` into each build, with the commit of its content. It says which published state the website shows.
- The build writes `contentVersion`, the version of the content format, into `.mica/schema.json`. Commit the changed file.

### Updates

- The setup reference for coding agents lists the icons of a collection, a singleton and a block.

## 0.17.0
Fri, 25 Dec 2026 14:30:05 GMT

### Minor changes

- New: a page gets the items of a `blocks()` field with typed values, and `_block` names the block. The live preview marks the values in a block.
- Breaking: images and files come from the media library, `media/` at the content root. The `path` of a file that is not an image now starts with `/media/`. New: the guide `setup/upgrade-0.17.md` and its script change a site from 0.16 to 0.17: media, media values and places.
- Breaking: a place reaches the website as a GeoJSON Feature, from a `location()` field. `<LocationMap>` and `mapView` take this value.
- Breaking: a `media({ accept: "image" })` field is `{ src, alt }` in each case, with `""` for no alt text; before, a field without the `alt` option was the image itself. Another media field is `{ path, alt }`, not a path.
- New: `<RichText>` from `@micacms/astro/components/RichText.astro` shows a rich text with a component of the website for each block. `_mica.blocks` of an entry has the values of the blocks.

### Patches

- The script for the update to 0.17 puts all files directly into media/ with --flat, for a small site. The setup guides ask the user about folders.

### Updates

- Only a test changed.
- The changes for the media library name the guide for the update to 0.17.
- The guide for the update to 0.17 also shows blocks and plugins.
- The build refuses an unknown field kind or option in a block of the model.
- The setup guide for agents says when to use a `blocks()` field.
- The script for the update to 0.17 gives files with the same bytes the shortest of their names, and the guide names the code that the type check does not find.
- The setup guide for agents describes blocks in rich text.

## 0.16.4
Mon, 07 Dec 2026 09:13:34 GMT

### Patches

- The setup reference explains `listed: "optional"`: a column that each editor can add to a collection's list.

## 0.16.3
Sun, 06 Dec 2026 15:54:41 GMT

### Patches

- In `astro dev`, a save reads and parses only the entries that it changed, not the whole collection. The other entries that move in the order get their new `_mica.position`. A new, deleted or renamed entry, a media file, or a change to the order still reads the whole collection. Reloads run one after another. `LoaderContext.store` has an optional `delete`, which Astro's store provides.

## 0.16.2
Tue, 10 Nov 2026 04:42:58 GMT

_Version update only_

## 0.16.1
Fri, 30 Oct 2026 14:29:32 GMT

### Patches

- The setup guides for coding agents and the README link to mica.build.

## 0.16.0
Tue, 27 Oct 2026 16:53:31 GMT

### Minor changes

- localize(site, name, data, locale) gives an entry or a singleton in one locale, with the fallback of each localized field. renderRichText takes a link option that gives each link its address, for example in the page's locale. localesOf(site, name, data) gives the locales that an entry is in: the default locale, and each locale where it has its own values, for getStaticPaths, lists, the sitemap and hreflang.

## 0.15.0
Mon, 26 Oct 2026 14:15:44 GMT

### Minor changes

- Breaking: the model uses id() and {id} in place of slug() and {slug}; related() and relatedAll() take IDs.

### Patches

- The live preview takes the parser that the site's Astro brings, and checks at the start that it places the fields right: @astrojs/compiler-rs is no longer a peer dependency. With the parser of Astro 7.0 to 7.2, dates, numbers and options cannot be clicked, and the dev server says so. The marker of the dev server says whether its port is confirmed.

## 0.14.0
Sun, 25 Oct 2026 18:05:04 GMT

### Patches

- When two dev servers of one content root run and one of them stops, the other one writes its note for the local editor again within two seconds, so that the editor keeps its preview.

## 0.13.0
Sat, 24 Oct 2026 13:39:21 GMT

### Minor changes

- @micacms/astro/preview: micaPreview() marks the text fields of each page in MICA_PREVIEW=1 astro dev, so that the editor's live preview can open a field from its text.
- In the live preview, renderRichText and transformRichText mark each block of a rich text, so that a click on a paragraph opens the field with the cursor in that paragraph.
- In the live preview, an image of a media field with alt text is marked too, with its place in a gallery.
- The hover label of the live preview can offer a second action, such as editing the related entry that a text comes from.
- In the live preview, dates, numbers, options, tags, maps and images without alt text can be clicked too: the preview's dev server reads the templates with Astro's parser and finds the fields that each element shows, also through components, with no change to the templates. A field of the page's own entry comes first; the others are buttons in its label. A rich text has one outline, and the rest of the page dims around the field. New peer dependency: @astrojs/compiler-rs, which Astro 7 installs.

### Patches

- The local editor's preview finds the dev server also when Astro takes another port, with micaPreview() in the config. The dev server deletes its note for the editor also on Ctrl+C, and never the note of another dev server.
- A content root that cannot be written, such as the read-only one of a self-hosted preview, gets a warning for the index of a reference set, as for the model, and the site builds.

### Updates

- The setup guides for coding agents use `mica start --preview` for the live preview, in place of a separate dev:preview script.
- The setup guides for coding agents add the live preview: micaPreview() in the Astro config and a dev:preview script.
- In the live preview, a rich text with unpublished changes has the outline around each changed paragraph, not around the whole text.
- In the live preview, a link also offers its address, and a section or a list offers its own fields, such as a layout, in the space around the elements inside it.
- In the live preview, a click on a field in a row of a list goes to that row: the dev server gives the template's map callback an index when it has none.

## 0.12.0
Mon, 19 Oct 2026 07:02:35 GMT

_Version update only_

## 0.11.0
Sun, 18 Oct 2026 06:05:29 GMT

### Minor changes

- renderRichText(text, entry.data) is async, finds the entry's images itself and optimizes them with Astro's getImage. getSingleton(site, name) reads a singleton with its type, inEditorOrder sorts in the editor's order, and _mica holds only position and images. In CI, the build fails when the committed .mica/schema.json is not the model in the code.
- In astro dev, the loader tells the local editor the dev server's address, for its Preview.
- mediaFile(site, path) gives the file on disk for a media path, to read a GPX track or another file at build time.
- The loader writes the index of each reference set from its JSON or CSV file to .mica/references/<name>.json, writes it again when the file changes in dev, and checks it in CI.
- The new @micacms/astro/components has <LocationMap>, a map of a coordinates value without styles of its own. mapView() gives the same view for a site's own map.

### Updates

- Run the tests on the source of the package, so a test run builds nothing first.
- Image fields are read with the shared field walker of @micacms/core.

## 0.10.0
Thu, 15 Oct 2026 04:37:22 GMT

_Version update only_

## 0.9.0
Wed, 14 Oct 2026 11:51:45 GMT

### Minor changes

- The build stops on a field option that @micacms/core does not know, such as a typo.
- Remove the root option of micaCollections: the content root is set only in defineSite({ root }).
- Read every entry and singleton from its own folder.

### Patches

- The setup guide pushes the branch once before the first Publish.
- An image path outside the content root never reaches Astro's `image()`. The package no longer has the keyword `astro-integration`, so `astro add` does not write a broken configuration.
- In astro dev, a change to src/mica.ts logs how to load the new model: Astro does not reload it by itself.
- Templates do not get the `_key` of repeater rows.
- A missing value reaches templates empty, never with its default.

### Updates

- A test of the loader at 1,000 entries.
- Import the internals of @micacms/core from @micacms/core/internal.

## 0.8.0
Tue, 13 Oct 2026 19:37:59 GMT

### Minor changes

- @micacms/astro/relations: related() and relatedAll() resolve relation fields with the site's types and warn in dev about a missing target; the setup reference names tags()
- Each entry has the images of its rich text in _mica.images, and renderRichText(text, { images }) gives them their Astro address, width and height

### Updates

- Comments only

## 0.7.0
Tue, 13 Oct 2026 14:06:11 GMT

### Minor changes

- Breaking: a second slug field among a collection's own fields stops the build; the setup reference says so, and names no coordinates options
- In dev, an entry that fails its schema is left out with a warning, so that an unfinished draft does not stop the collection; a build still fails

### Patches

- The setup reference names the patternMessage option of text fields

## 0.6.0
Tue, 13 Oct 2026 11:14:11 GMT

### Minor changes

- The build fails when an entry is in the other layout, and names the files and `npx mica migrate-layout`; before, the entries were missing from the site without an error.
- The loaders warn about a relation to a missing entry and a missing media file. `micaCollections(site, { strict: true })` fails the build instead.
- Breaking: requires Astro 7 and Node 24 or newer. `@micacms/core` and zod 4 are now peer dependencies: install `@micacms/core` beside `@micacms/astro`.
- Breaking: no longer re-exports `readCollection`, `readSingleton`, `memorySource`, `fileSystemSource`, `ContentReadError`, `ContentSourceError`, `ORDER_FILE` and their types. Import them from `@micacms/core` (and `fileSystemSource` from `@micacms/core/node`).
- Breaking: a `media({ accept: "image" })` field reaches Astro as an Astro image (`ImageMetadata`, optimized like `image()`), and with `alt` as `{ src, alt }`, so `<Image {...entry.data.cover} />` needs no helper. Other media stay paths. `CollectionDocument` and `SingletonDocument` have the image types. `AstroCollectionConfig.schema` is now a function that takes Astro's `image()`.

### Patches

- The setup guides add the `mica` and `check` scripts to the project's package.json.
- The setup guides show the proposed model and every change to the website's files in plain words, with recommendations, and wait for approval before they convert anything; they ask where alt text goes, exclude the model and the content from Tailwind CSS 4, and end with a report that holds the commit and push commands.

### Updates

- The setup guides use `media({ alt: "required" })` for images that carry meaning.
- The content-collections guide uses `mica import`, gives the commit and push commands, and lets the user choose how to keep an order field.

## 0.5.0
Tue, 13 Oct 2026 04:44:02 GMT

### Minor changes

- Ship setup guides for coding agents in `setup/`: a new or empty Astro project, and a project with content collections. https://micacms.com/setup.md sends an agent to them.
- The published manifest names `@micacms/astro` without a version, so a package update no longer changes it, and it records each collection's layout.
- `micaCollections()` refuses a field kind it does not know, so a typo in the model fails the build instead of making the collection read-only in Mica.

## 0.4.0
Sun, 11 Oct 2026 15:57:57 GMT

_Version update only_

## 0.3.0
Sat, 10 Oct 2026 18:31:39 GMT

_Version update only_

## 0.2.2
Sat, 10 Oct 2026 15:31:13 GMT

_Version update only_

## 0.2.1
Sat, 10 Oct 2026 14:58:49 GMT

_Version update only_

## 0.2.0
Mon, 31 Aug 2026 06:07:50 GMT

### Minor changes

- A larger refactor. Saves now land in a draft workspace and an explicit Publish writes them to the repository as one commit — a working tree under the local connector, a draft store behind the provider connectors. The editor split into composable packages: an authentication-neutral runtime, the admin SPA as built assets, a server-only OIDC gate, and two composition roots — `@micacms/editor` (`npx`, loopback, no authentication code at all) and `@micacms/self-hosted` (Docker, behind OIDC). `MICA_MODE` is gone: the mode is which app you run. `@micacms/model` was renamed to `@micacms/core`.

