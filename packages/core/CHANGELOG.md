# Change Log - @micacms/core

This log was last generated on Sat, 02 Jan 2027 16:51:36 GMT and should not be manually modified.

## 0.22.0
Sat, 02 Jan 2027 16:51:36 GMT

### Minor changes

- Plugins are removed: `defineSite` has no `plugins`, and the plugin types are gone. A media value is always a file in the media library: the type `ExternalMediaValue` is removed, and `MediaValue` is now `MediaFileValue`.

### Updates

- The tests remove their temporary folders.

## 0.21.1
Fri, 01 Jan 2027 22:51:35 GMT

_Version update only_

## 0.21.0
Fri, 01 Jan 2027 08:01:46 GMT

### Updates

- A comment uses the name of the new example website.
- The rule for texts that the editor shows read-only is in the core, for the editor and `mica check`.

## 0.20.1
Thu, 31 Dec 2026 16:08:34 GMT

_Version update only_

## 0.20.0
Thu, 31 Dec 2026 15:11:30 GMT

### Updates

- The README says that Mica is a public beta.

## 0.19.2
Wed, 30 Dec 2026 23:01:43 GMT

_Version update only_

## 0.19.1
Wed, 30 Dec 2026 22:16:49 GMT

_Version update only_

## 0.19.0
Wed, 30 Dec 2026 15:25:51 GMT

_Version update only_

## 0.18.1
Tue, 29 Dec 2026 07:32:03 GMT

### Minor changes

- `groups` of `defineSite()` groups and orders the collections and the singletons in the editor's menu.

## 0.18.0
Mon, 28 Dec 2026 10:17:12 GMT

### Minor changes

- `.mica/schema.json` has `contentVersion`, the version of the content format. A Mica with another version opens the website read-only. The next build changes the committed file one time.
- A collection and a singleton can have an `icon` for the editor's menu. Blocks have the same, larger set of icons.

### Updates

- The comparison of two versions and the names of new entries and files are in the internal entry point, for the runtime and the editor.
- The rules for links, renames and pending changes are in the internal entry point, for the runtime.
- A text with many hyphens becomes an ID without a slow search. The IDs stay the same.

## 0.17.0
Fri, 25 Dec 2026 14:30:05 GMT

### Minor changes

- New: `blocks` of `defineSite()` with `block()` defines a named set of fields one time, with its card in the editor as data: `icon`, `titleField`, `summaryFields` and `thumbnailField`. The manifest carries the definitions.
- New: `blocks()` is a list of blocks whose fields can differ, from `blocks` of `defineSite()`. Each item is stored as `{ "_key", "_block", …values }`. `_block` tells the items apart in the types too: `InferCollection` and `InferSingleton` take the site's blocks (`SiteBlocks`). An item with a block that the field does not permit stays in the file, and Publish, `mica check` and the build report it.
- Breaking: every media file is in one library, `media/` at the content root, and a path has one form, `/media/…`, in fields and in rich text. A path from the folder of the entry (`media/…`) is refused. The guide `setup/upgrade-0.17.md` in `@micacms/astro` changes an existing site.
- Experimental: the types of the `issues` hook of a plugin (`PluginIssuesHook`): it gets the texts of a saved document and returns advice about them.
- Breaking: the field `coordinates()` is now `location()`, and a place is a GeoJSON Feature with a Point: `{ "type": "Feature", "geometry": { "type": "Point", "coordinates": [longitude, latitude] }, "properties": {} }`, with the zoom of the map in `properties`. A value of `{ lat, lng }` is refused with a message that names the shape; the guide `setup/upgrade-0.17.md` in `@micacms/astro` changes stored values. `coordinatesOf(value)` gives `{ latitude, longitude }`. The type `Coordinates` is now `LocationValue`. The type `Localize` keeps a pair of values as a pair.
- Breaking: a media value is one object. A `media()` field stores `{ "path": … }`, and `{ "path": …, "alt": … }` with the `alt` option; a plain path is refused with a message that names the shape. The value can hold free `properties`, and the format has a second shape for a file at a media provider (`provider`, `id`, `url`, `type`). The type `MediaWithAlt` is now `MediaFileValue`.
- Experimental: `plugins` in `defineSite` names the plugins of the site, as plain data (`name`, `package`, `options`), and the manifest carries the list. A reader leaves out a plugin item that it cannot read, with a warning. New types: `Plugin`, `PluginDeclaration` and `PluginCapability`. Mica does not load plugins yet.
- New: a `richText()` field can permit blocks between its paragraphs: `richText({ blocks: ["quote"] })`. In the `.mdoc` file, a block is a Markdoc tag with its values as attributes. `@micacms/core` now depends on `@markdoc/markdoc`.

### Updates

- Functions that find and correct the paths of media in a document, for the runtime.
- `otherTags` in the internal entry point names the tags in a text that are not a permitted block.
- One function decides the folder of a new file, for the server and the editor.

## 0.16.4
Mon, 07 Dec 2026 09:13:34 GMT

### Minor changes

- A field option `listed: "optional"` offers a column in the collection's list that each editor can add; `listed: true` columns are shown by default. `listedFields` returns only the `listed: true` fields, and `optionalListedFields` the optional ones.

## 0.16.3
Sun, 06 Dec 2026 15:54:41 GMT

_Version update only_

## 0.16.2
Tue, 10 Nov 2026 04:42:58 GMT

_Version update only_

## 0.16.1
Fri, 30 Oct 2026 14:29:32 GMT

### Updates

- The package homepage is mica.build.

## 0.16.0
Tue, 27 Oct 2026 16:53:31 GMT

### Minor changes

- A site can declare locales, defaultLocale and fallback, and a field can be localized: it stores a value for each locale, as the object pattern does. After localize(), a required localized field is never null. A url can name {locale}, with prefixDefaultLocale as in Astro, and the values of a localized id() must be unique in each locale. localesOf() gives the locales that an entry is in, from its own values, and missingTranslations() counts the translations that a locale misses.

## 0.15.0
Mon, 26 Oct 2026 14:15:44 GMT

### Minor changes

- The url of a collection can name other fields beside {id}, such as /{activity}/{id}: a select or relation without multiple, or a date without a time, each as a whole part of the path. A relation gives the ID of its entry.
- Breaking: an entry's identity is its ID. slug() is now id() (field kind "id", types IdField and IdOptions), slugField is idField, {slug} in a url is {id}, and slugify, isValidSlug, resolveSlugField and collectionSlugs are toId, isValidId, resolveIdField and collectionIds. ContentEntry, DocumentLink, PathOwner and UnreadableEntry have id in place of slug. Change slug() to id() in the model; the content files stay as they are unless you rename the field's key.

### Patches

- DevServerMarker has confirmed: whether the port in its address is the one that the dev server listens on.

### Updates

- The description of itemLabel says that a single relation can name a row.

## 0.14.0
Sun, 25 Oct 2026 18:05:04 GMT

### Minor changes

- `defineSite({ label })` names the website for its editors, with 60 characters at most. The model file `schema.json` keeps the label; an older Mica ignores it.

## 0.13.0
Sat, 24 Oct 2026 13:39:21 GMT

_Version update only_

## 0.12.0
Mon, 19 Oct 2026 07:02:35 GMT

### Patches

- The content root can be given in any spelling, such as D:/site/content on Windows: Mica resolves it before it checks that a path stays inside.

## 0.11.0
Sun, 18 Oct 2026 06:05:29 GMT

### Minor changes

- A coordinates field can show a map in the editor: `coordinates({ map: "liberty" })` uses an OpenFreeMap style ("liberty", "bright" or "positron"), and `{ style, hosts }` uses a style of your own. The style address and the hosts must use https, and each host is an origin.
- collection({ url: "/news/{slug}" }) and singleton({ url: "/about" }) name the page of an entry on the website.
- devServerMarkerPath in @micacms/core/node names the file in which astro dev tells the local editor its address.
- A media field's `accept` takes a list of file types, such as ["gpx", "kml"]. Mica knows images, PDF, GPX, KML, GeoJSON, ZIP and CSV.
- Reference sets: defineSite({ references }) with referenceSet() declares data of the website that Mica never edits, and a relation can point to it. The reference check reads its index in .mica/references/.
- A coordinates value can store the zoom of the map, from 0 to 22: { lat, lng, zoom }.

### Patches

- The links of a document (relations, media, and the images and links in rich text) are read by one rule, which Mica, the website build and mica check share.

### Updates

- Run the tests on the source of the package, so a test run builds nothing first.

## 0.10.0
Thu, 15 Oct 2026 04:37:22 GMT

_Version update only_

## 0.9.0
Wed, 14 Oct 2026 11:51:45 GMT

### Minor changes

- Rich text in a repeater row is stored in a file named by the row's key, such as `sections.k3f9a2.body.mdoc`, not by its number, so a new order of the rows changes only `index.json`. Rows with rich text have a `_key` in the JSON.
- A save keeps the keys and the `.mdoc` files that the model does not declare, so content for a newer field is not lost. A `default` fills a field only in a new entry; a read fills a missing value with its empty value. `withDefaults` is now `withEmptyValues`, `emptyValue` and `declaresDocument` are new, and `serializeEntry` takes the stored JSON. New recipe `remove-field.mjs`.
- The model refuses two names that differ only in case, a `slugField` that is not a slug, a lower bound above an upper one, and a default that is not a valid value. `readManifest` reads a manifest for every reader: an unknown field option makes its collection read-only, and a manifest without the protocol envelope is refused. Slugs without `_order.json` are in code-unit order; text sorts in one fixed collation; date bounds and sorts compare dates. Option types are the field types without `kind`, an object is never null, and `multiple` is `true` or absent.
- The main entry point exports only the public API: the model and its types, validation, the content format, the readers and the model file. Mica's own packages use the new `@micacms/core/internal`, which semver does not cover. Removed: `getCollection`, `getSingleton`, `uniqueSlug`, `toIssues` and the export of `HEX_COLOR`.
- Keep every entry and every singleton in its own folder with `index.json`; a singleton is `content/<name>/index.json`. `media` is a reserved name for a collection or a singleton, because the shared media folder sits beside their folders. The manifest records no layout. `entryFolder` and `entryDataPath` are new. Removed: `collectionEntryPath`, `singletonPath`, `entryLayout`, `deriveLayout`, `recordLayout`, `misplacedFiles`, `LayoutError`, `RowNumberError`, `keyRepeaterRows`, `numberedDocuments`, `EntryLayout` and `ManifestLayout`. Changed: `entryFiles(folder, serialized)` and `collectionSlugs(source, name)`.

### Patches

- Refuse a text pattern that repeats a group with a repeat inside, such as (a+)+: it can take very long on a short value.
- `contentPath` refuses `.git` as a path segment, and a `media()` value must stay inside the content root.

### Updates

- Conformance fixtures for the content format specification.

## 0.8.0
Tue, 13 Oct 2026 19:37:59 GMT

### Minor changes

- tags(): a field kind for a free list of short words, with max, maxLength, suggestions and default
- collectionSlugs lists a collection's URLs without reading entries, and readCollection reads eight entries at a time
- The rich-text toolbar takes a preset, "minimal", "default" or "full", or a list of features, which now include "table" and "image"; an unknown toolbar stops the model from loading. Shared rules for paths in rich text (markdocImages, markdocTargets, resolveMarkdocTarget, richTextValues)

### Updates

- Migration recipes and their tests, not in the package

## 0.7.0
Tue, 13 Oct 2026 14:06:11 GMT

### Minor changes

- Breaking: a collection's own slug field is read from the entry's file name and typed as string, never null; defaultSort.field must be a field key or 'position'; the coordinates options defaultCenter and defaultZoom are removed
- Breaking: validation messages name the field and the limit, such as 'Title can have at most 120 characters (now 134).', and the unused coordinatesSchema export is removed; text fields take an optional patternMessage
- relinkReferences points the relations to an entry at its new URL, nested fields included
- mapMedia applies a function to every media path in a payload, nested fields included

### Patches

- required accepts false; every builder option has a description

## 0.6.0
Tue, 13 Oct 2026 11:14:11 GMT

### Minor changes

- Add `media({ alt: "required" | "optional" })`: the field stores `{ path, alt }`, and `"required"` refuses an image without alt text. A `media()` without the option still stores a path. A stored path reads as one without alt text; with `"required"`, the build fails until each such image has alt text.
- Breaking: an entry in the other layout is now an error (`LayoutError`), not hidden. A model change that adds the first, or removes the last, rich-text or media field changes where entries are stored; until the files move, the reader names them. `misplacedFiles` lists them.
- Add `collectReferences` (every relation and media path in a document, nested fields included) and `createReferenceCheck` (the ones that point at nothing).
- Breaking: a text field's `pattern` must now match the whole value, and is compiled with the `u` flag. An invalid pattern stops the model from loading. For "contains", write `.*x.*`.
- Breaking: zod 4 is now a peer dependency, so a site has one zod, shared with Astro. Requires Node 24 or newer. The package ships its `src/`, so the declaration maps resolve.
- Breaking: removed exports that nothing used: `collectMediaIds`, `walkFields`, `mediaRefSchema`, `collectionSchema`, `singletonSchema` and the `SchemaMode` type. `fieldsSchema` and `validateFields` no longer take a mode: pass the options as the second or third argument.
- `fieldsSchema` and `validateFields` take an `image` resolver for `media({ accept: "image" })`, and the inference types take the image type as a second parameter.

## 0.5.0
Tue, 13 Oct 2026 04:44:02 GMT

### Minor changes

- The manifest records the `layout` of each collection and singleton, and `ProtocolManifest` types it.
- Keep the value of a field kind that this build does not know when validating, instead of failing.
- Remove the draft-store and repository-port types (`DraftStore`, `memoryDraftStore`, `RepositoryConnector`, `CommitInput`, `Change`, `checkCommitPaths`, `ConnectorError`, `ConflictError`). The working tree's files and their errors are in `@micacms/runtime` now.

## 0.4.0
Sun, 11 Oct 2026 15:57:57 GMT

### Updates

- Security: refuse every content path that could leave the content root, in every connector and in the media routes; no write or delete can name the root itself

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

- The Publish page can show what a pending change does, as a before/after comparison rather than a diff: each changed field is one row with the stored value beside the staged one, worded by the field type — Yes/No for booleans, option labels for selects, file names for media, breadcrumbs into sections. The server gained `GET /api/admin/changes/compare`, which reads the same document from the repository and from the pending workspace — HEAD versus the working tree locally, the repository versus the draft overlay when deployed.
- A larger refactor. Saves now land in a draft workspace and an explicit Publish writes them to the repository as one commit — a working tree under the local connector, a draft store behind the provider connectors. The editor split into composable packages: an authentication-neutral runtime, the admin SPA as built assets, a server-only OIDC gate, and two composition roots — `@micacms/editor` (`npx`, loopback, no authentication code at all) and `@micacms/self-hosted` (Docker, behind OIDC). `MICA_MODE` is gone: the mode is which app you run. `@micacms/model` was renamed to `@micacms/core`.

### Updates

- Migrated the repository tooling from pnpm workspaces to Rush.

