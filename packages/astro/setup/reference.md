# Mica reference for setup

The guides link here. Read the section that a step names.

## Commands

| Command | What it does |
| --- | --- |
| `npx mica init` | Writes a starter `src/mica.ts` and `src/content.config.ts`. Never overwrites a file |
| `npx astro sync` | Runs the Mica loaders, which write the model to `content/.mica/schema.json` |
| `npx mica check` | Checks every entry against `content/.mica/schema.json`. Exit code 1 on an error |
| `npx mica import` | Moves Astro collections into Mica, from Astro's data store. See [content-collections.md](./content-collections.md#6-convert-the-entries) |
| `npx mica start` | Opens the editor in the browser. Only for the user; do not run it yourself |

Run `npx mica` only in the project folder, after `@micacms/editor` is
installed. Without it, npx installs and starts the package `mica` from npm,
which is not Mica. `npx @micacms/editor <command>` is always Mica.

`mica check` reads the model from `content/.mica/schema.json`. After every
change to `src/mica.ts`, run `npx astro sync` before `npx mica check`.

## The content model

`src/mica.ts` exports one `defineSite(...)`:

```ts
import { collection, defineSite, singleton, id, text } from "@micacms/core";

export const site = defineSite({
  root: "./content",
  collections: {
    news: collection({
      label: "News",
      labelSingular: "Article",
      fields: { title: text({ required: true }), id: id({ label: "ID", from: "title" }) },
    }),
  },
  singletons: {
    settings: singleton({ label: "Website", fields: { siteName: text({ required: true }) } }),
  },
});
```

Rules that `defineSite` enforces:

- Collection, singleton and field names are lowerCamelCase and start with a
  letter: `news`, `teamMembers`, `publishedOn`. Not `team-members`.
- A name is a collection or a singleton, not both.
- Every collection has one `id()` field among its own fields. Its value is
  the entry's ID: the name of its folder, and `{id}` in the collection's
  `url`. A second one there stops the build; an ID in an object (such as one
  per language) is fine and can be empty.
- A `relation()` names a collection of the same model.
- A `select()` has at least one option.

Collection options: `label` (required), `labelSingular`, `description`, `icon`
(in the editor's menu; the list is below), `titleField` (the field the editor
shows as the entry's title; default `title`, else the first `text()` field),
`idField`, `sortable` (editors can order the entries by hand), `defaultSort: {
field, direction }` (a field name or `"position"`) and `url` (the page of an
entry on the website, such as `/news/{id}`, or `/{activity}/{id}` with the
value of a select, relation or date field of the entry as a whole part of the
path; with `MICA_SITE_URL`, the editor links to it). Without `defaultSort`, the
editor lists the entries by position: the manual order, or the IDs in
alphabetical order before anybody ordered them. Singleton options: `label`,
`description`, `icon`, `fields`, `url` (such as `/about`).

The editor's menu shows the collections and then the singletons. `groups` of
`defineSite` gives it headings and an order of your own, with both kinds in one
group: `groups: [{ label: "Pages", items: ["home", "pages"] }, { label:
"General", items: ["settings"] }]`. `items` are names from the model, each one
time at most. What is in no group comes last, below "Other".

Icons, for a collection, a singleton and a block: `audio`, `award`, `bed`,
`book`, `building`, `button`, `calendar`, `camera`, `car`, `chart`, `clock`,
`code`, `columns`, `file`, `food`, `form`, `gallery`, `globe`, `heart`, `home`,
`image`, `info`, `link`, `list`, `mail`, `map`, `message`, `mountain`, `music`,
`news`, `people`, `person`, `phone`, `product`, `question`, `quote`, `route`,
`search`, `settings`, `shop`, `star`, `table`, `tag`, `text`, `ticket`, `tool`,
`video`, `work`. Leave `icon` out when none fits.

Reference sets: data from a file of the website that Mica never edits, such as
thousands of place names. `defineSite({ references: { places: referenceSet({
label: "Places", file: "src/data/places.json", id: "slug", title: "name" }) } })`.
The file is JSON (a list, or an object by id) or CSV with a header row. The name
is the name of the website's own Astro collection for that file, for example
`file("src/data/places.json")`. A `relation({ collection: "places" })` stores
an item's id, and the build writes `.mica/references/places.json`: commit it.
On a page, `related("places", tour.data.summit)` reads the item. Use a reference
set when nobody edits the data in Mica, or when it is larger than the editor's
lists are for.

Blocks: named sets of fields for the parts of a page. `defineSite({ blocks: {
quote: block({ label: "Quote", icon: "quote", titleField: "text", fields: {
text: textarea(), source: text() } }) } })`. `icon`, `titleField`,
`summaryFields` (a list of field keys) and `thumbnailField` (a media field that
accepts images) describe the block's card in the editor. A `blocks()` field is a
list of these blocks: `parts: blocks({ label: "Page parts", blocks: ["quote",
"cta"] })`. It goes in a collection, a singleton or an `object()`, not in a
`repeater()` or a block. For items that all have the same fields, use a
`repeater()`. Write a component for each
block and choose it by `_block`, which also narrows the type:
`{page.data.parts.map((part) => <>{part._block === "quote" && <Quote {...part} />}</>)}`.

Blocks in rich text: `body: richText({ blocks: ["quote", "callout"] })`. In the
`.mdoc` file, a block is a tag on lines of its own between the paragraphs, with
its values as attributes: `{% quote text="It works." source="Anna" /%}`. The
value of the block's own `richText()` field goes between the tags:
`{% callout tone="info" %}`, the text, `{% /callout %}`. A `localized` field has
one plain value there. Such a block can have one `richText()` field, not in an
object or in a repeater. On the page, use `<RichText text={entry.data.body}
from={entry.data} blocks={{ quote: Quote }} />`, the default export of
`@micacms/astro/components/RichText.astro`: `renderRichText` leaves the blocks
out.

Options of every field: `label`, `description`, `required`, `listed` (a column
in the entry list; `"optional"` offers a column that each editor can add), `readonly`, `hidden`, `group`, `width` (`"full"`, `"half"`,
`"third"`), `localized` (a value for each locale; see "Localization (i18n)").

| Field | Stored as | Other options |
| --- | --- | --- |
| `text()` | string | `minLength`, `maxLength`, `pattern` (must match the whole value), `patternMessage` (what the editor reads when it does not), `placeholder`, `default` |
| `textarea()` | string | `minLength`, `maxLength`, `rows`, `placeholder`, `default` |
| `richText()` | Markdoc in its own `.mdoc` file | `toolbar`: `"minimal"`, `"default"`, `"full"` (with tables and images), or a list of features; `blocks`: names from the site's `blocks`; `maxLength`, `default` |
| `number()` | number | `min`, `max`, `step`, `integer`, `unit`, `default` |
| `boolean()` | boolean | `default` |
| `date()` | `"YYYY-MM-DD"`, or an ISO timestamp with `includeTime: true` | `includeTime`, `min`, `max`, `default` |
| `email()` | string | `placeholder`, `default` |
| `url()` | string | `placeholder`, `default` |
| `id()` | string | `from` (the field to make it from), `maxLength` |
| `select()` | string, or string[] with `multiple` | `options: [{ label, value }]` (required), `multiple`, `default` |
| `object()` | object | `fields` (required), `collapsible`, `collapsed` |
| `repeater()` | array of objects | `fields` (required), `min`, `max`, `itemLabel`, `addLabel` |
| `blocks()` | array of `{ "_key", "_block": "quote", …values }` | `blocks` (required: names from the site's `blocks`), `min`, `max`, `addLabel` |
| `relation()` | the ID of an entry | `collection` (required), `multiple` |
| `media()` | `{ path }`, or `{ path, alt }` with `alt` | `accept: "image" \| "document" \| "any"`, `multiple`, `max`, `alt: "required" \| "optional"`. `alt: "required"` asks for the alt text of an image that is there; `required: true` asks for the image |
| `color()` | `"#rrggbb"` | `presets`, `default` |
| `location()` | a GeoJSON Feature: `{ "type": "Feature", "geometry": { "type": "Point", "coordinates": [8.54, 47.37] }, "properties": {} }`, with the longitude first. `coordinatesOf(value)` from `@micacms/core` gives `{ latitude, longitude }` | `map`: a map in the editor to pick the place. `"liberty"`, `"bright"` or `"positron"` (OpenFreeMap styles), or `{ style, hosts }` with `https` addresses. Without `map`, there is no map |
| `tags()` | `["design", "web"]` | `max`, `maxLength`, `suggestions`, `default` |

For a free list of strings, such as tags or keywords, use `tags()`. For a fixed
list of choices, use `select({ multiple: true, options })`.

## The files on disk

Each entry and each singleton is a folder with `index.json`.

```
content/
├── .mica/schema.json            the model; written by `astro sync`, commit it
├── news/                        a collection: a folder per entry
│   ├── _order.json              optional: the manual order of a sortable collection
│   └── hello-world/             the folder name is the ID
│       ├── index.json           all fields except rich text
│       └── body.mdoc            one file per rich-text field, named after it
├── settings/                    a singleton
│   └── index.json
└── media/                       the media library: every file that a field uses
    ├── logo.png
    └── news/hello-world/cover.jpg
```

- An ID has lowercase letters, digits and single hyphens: `hello-world`. The
  ID field in the JSON has the same value as the folder or file name. Where
  they differ, Mica uses the name.
- A media path starts with `/media/`: `/media/news/hello-world/cover.jpg`. It has
  the same form in rich text. Each field can use each file.
- Mica does not read or show other files in the folder of an entry, such as a map
  that a script of the website writes. It moves them with the entry.
- A rich-text field in an object gets a dotted file name: `seo.intro.mdoc`. In
  a repeater, each row with rich text has a key, `"_key"`, as its first value: a
  letter, then 3 to 15 letters or digits, different for each row of the list.
  The file names the row by its key: `sections.k3f9a2.body.mdoc`. Each
  item of a `blocks()` field has a key too, with or without rich text.
- An empty field is `null` in the JSON. An empty list is `[]`, an unset
  boolean is `false`, and an `object()` holds its empty fields.
- Markdoc is Markdown plus `{% tags %}`. Raw HTML is not rendered: Markdoc
  escapes it.

### Write entries with a script

To write many entries, use the functions Mica itself uses. Then the files are
byte for byte what the editor writes. Run `npx astro sync` first, so that the
model is in `content/.mica/schema.json`. Put the script inside the project, so
that `@micacms/core` resolves from its `node_modules`.

```js
// scripts/write-entries.mjs — run with `node scripts/write-entries.mjs`
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { entryFiles, entryFolder, serializeEntry } from "@micacms/core";

const ROOT = "content";
const model = JSON.parse(await readFile(join(ROOT, ".mica/schema.json"), "utf8"));

async function write(folder, fields, data) {
  for (const [path, contents] of Object.entries(entryFiles(folder, serializeEntry(fields, data)))) {
    await mkdir(dirname(join(ROOT, path)), { recursive: true });
    await writeFile(join(ROOT, path), contents);
  }
}

// An entry: `content/<collection>/<id>/index.json`, and a `.mdoc` file for each rich-text field.
export async function writeEntry(collection, id, data) {
  await write(entryFolder(collection, id), model.collections[collection].fields, data);
}

// A singleton: `content/<name>/index.json`.
export async function writeSingleton(name, data) {
  await write(entryFolder(name), model.singletons[name].fields, data);
}

// The manual order of a sortable collection. IDs that it does not name come after.
export async function writeOrder(collection, ids) {
  await writeFile(join(ROOT, collection, "_order.json"), `${JSON.stringify(ids, null, 2)}\n`);
}

// Example: `data` has every field, rich text as a Markdoc string, and media as
// `{ path: "/media/<file>" }`, or `{ path, alt }` for a `media({ alt })` field.
// await writeEntry("news", "hello-world", {
//   title: "Hello, world",
//   id: "hello-world",
//   publishedOn: "2026-01-15",
//   cover: { path: "/media/news/hello-world/cover.jpg", alt: "The team at the opening" },
//   body: "The first article.",
// });
```

`serializeEntry` gives each repeater row with rich text, and each block, a new
key when it has none. If the script writes an entry a second time, keep the keys: read the
`_key` of each row from the entry's `index.json` and put it into the data.
Otherwise the old `.mdoc` files of those rows stay behind.

The script does not copy media files. Copy each file to
`content/media/<collection>/<id>/<file>` yourself. Delete the script when the
content is written, unless the user wants to keep it.

## Render the content in Astro

`micaCollections(site)` makes one Astro collection per collection and per
singleton. Pages use the normal Astro API.

```astro
---
// src/pages/news/[id].astro
import { getCollection } from "astro:content";
import { getSingleton, renderRichText } from "@micacms/astro";
import { site } from "../../mica";

export async function getStaticPaths() {
  const news = await getCollection("news");
  return news.map((article) => ({ params: { id: article.id }, props: { article } }));
}

const { article } = Astro.props;
const settings = await getSingleton(site, "settings");
const body = await renderRichText(article.data.body, article.data);
---
<h1>{article.data.title}</h1>
<div set:html={body} />
<footer>{settings.siteName}</footer>
```

- `entry.id` is the ID.
- A singleton is a collection with one entry. Its id is the singleton's name.
  `getSingleton(site, "settings")` returns its data with its type, and fails the
  build while it has no content.
- Rich text is a Markdoc string. `await renderRichText(text, entry.data)`
  returns HTML in an `<article>` element. It is async: use `await`. There is no
  `render(entry)` and no `<Content />` for Mica collections.
- A date is a `"YYYY-MM-DD"` string. `new Date()` reads it as UTC midnight,
  so format it in UTC, or it shows the day before west of UTC:
  `new Date(value).toLocaleDateString("en-GB", { timeZone: "UTC" })`.
- With `includeTime: true`, the value is a moment. The editor saves it in UTC,
  such as `"2026-11-12T17:30:00.000Z"`, and shows it in the time zone of the
  person's computer. Format it in the time zone of the website, not in UTC:
  `new Date(value).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Zurich" })`.
- A relation is an ID. `related` from `@micacms/astro/relations` returns the
  entry, typed, and leaves out a missing one with a warning in `astro dev`:
  `await related("team", article.data.author)`. `relatedAll` does the same for
  a list.
- Do not depend on the order of `getCollection()`. Sort by a date field, or
  in the editor's order: `entries.sort(inEditorOrder)` (from `@micacms/astro`).
  It follows the collection's `defaultSort`, else the manual order.

### Localization (i18n)

Give the site its locales, the same as Astro's `i18n`, and mark each field
that has a translation with `localized: true`:

```ts
export const site = defineSite({
  locales: ["de", "en"],
  defaultLocale: "de",
  collections: {
    pages: collection({
      label: "Pages",
      fields: {
        id: id(),
        title: text({ required: true, localized: true }),
        body: richText({ localized: true }),
        image: media({ accept: "image" }),
      },
    }),
  },
});
```

- A localized field is stored as `{ "de": …, "en": … }`, and rich text as
  `body.de.mdoc` and `body.en.mdoc`. `required` applies to the default locale.
- `localize(site, "pages", page.data, Astro.currentLocale)` from
  `@micacms/astro` gives the data in one locale. A missing value falls back to
  `fallback`, then to `defaultLocale`. `localized: { fallback: false }` keeps
  it empty.
- An `object()`, a `repeater()`, a `blocks()` and a collection's ID field cannot
  be localized. Localize the fields inside.
- Links in rich text: `renderRichText(text, data, { link })` gives each link
  the address in the page's locale, so editors write one address, such as
  `/team/`.
- The labels of `select()` options are the editor's. A name of an option that
  the website shows belongs in a localized field.
- A `url` can name `{locale}`, such as `/{locale}/news/{id}`, so that the
  editor's preview and links show the page of the form's language. Without
  `prefixDefaultLocale: true` in `defineSite`, as in Astro, the default
  locale's address has no prefix: `/news/hello`.
- A localized `id()`, such as a `slug`, must be unique in each locale:
  `npx mica check` and Publish report a duplicate.
- `localesOf(site, "pages", page.data)` from `@micacms/astro` gives the
  locales that an entry is in: the default locale, and each locale where every
  required localized field has its own value. Use it in `getStaticPaths`, a
  list, the sitemap or `hreflang` only when the user wants no page that shows
  the fallback. Ask the user first.
- `npx mica check` lists the missing translations of each locale. They are
  not errors.
- Content that is different in each language: one collection for each locale.

### Images

A `media({ accept: "image" })` field reaches Astro as an image that Astro
optimizes, the same as `image()` in an Astro collection. The value is
`{ src, alt }`, where `src` is `ImageMetadata`. No helper is needed:

```astro
---
import { Image } from "astro:assets";
const { cover } = article.data; // media({ accept: "image", alt: "required" })
---
{cover && <Image {...cover} />}
```

- Without the `alt` option, `alt` is `""`: `<Image {...logo} />`, or
  `<Image src={logo.src} alt={companyName} />`.
- A `media({ accept: "image", multiple: true })` field is an array of them.
- On disk, the field holds `{ "path": "/media/news/hello-world/cover.jpg" }`, or `{ path, alt }`.
- An image in rich text (`![Alt](/media/plan.png)`) gets its file from the
  entry's data:
  `await renderRichText(entry.data.body, entry.data)`. Astro optimizes it.
  The site needs Astro's image service, `sharp`, as for `<Image>`.
- A `media()` without `accept: "image"`, for example a PDF, is `{ path, alt }`
  with its path in the library: `/media/news/hello-world/plan.pdf`. To link to it, use
  `import.meta.glob("../../content/media/**/*.pdf", { query: "?url", import: "default", eager: true })`.

### What Markdoc renders differently from Astro's Markdown

- Headings have no `id`. `renderRichText(source, entry.data, { headingIds: true })`
  adds the same ones as Astro. Use it when a page or a link needs them.
- Code blocks are not highlighted. To add it, pass a Markdoc node in
  `renderRichText(source, entry.data, { config })`; see
  https://markdoc.dev/docs/nodes. Ask the user first.
- The HTML has an `<article>` around the text. A CSS rule for a direct child,
  such as `.post > p`, needs a change.
- A bare address, such as `hello@example.com`, is not a link. Write
  `[hello@example.com](mailto:hello@example.com)`.
- Raw HTML, MDX components and footnotes are not rendered. `mica check` warns
  about them.
- Quotes and dashes stay as they are typed. Astro's Markdown makes `Don’t` from
  `Don't`. Type the curly character in the content if the website needs it.
- A `{% tag %}` renders only if `config.tags` declares it.
