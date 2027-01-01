# The Mica content format

**Version 1**, for Mica 1.x. This document is normative. The words MUST, MUST
NOT, SHOULD and MAY are used as in RFC 2119. A tool that writes content which
Mica reads, or reads content which Mica writes, follows these rules. Every
example here is a fixture in `packages/core/test/fixtures/format/`, and a test
reads it with Mica and writes it back byte for byte.

The content model (`src/mica.ts`) defines the collections, the singletons and
their fields. This document says how their content is stored. The model itself
is in [Content model](https://mica.build/docs/content-model/) and
[Fields](https://mica.build/docs/reference-fields/).

## 1. The content root

All content is in one folder, the **content root**, in a Git repository. The
content root holds:

| Path | What it is |
| --- | --- |
| `.mica/schema.json` | The model, written by the Astro build (section 9). |
| `.mica/references/<name>.json` | The index of a reference set, written by the Astro build (section 9.1). |
| `<collection>/` | One folder for each collection. |
| `<collection>/<id>/` | One folder for each entry of a collection. |
| `<collection>/_order.json` | The manual order of a collection (section 7). Optional. |
| `<singleton>/` | One folder for each singleton. |
| `media/` | The media library (section 6). |

Anything else in the content root MUST be left alone by a writer and MUST be
ignored by a reader.

### 1.1 Names

- A collection, singleton or field name MUST match `^[a-z][a-zA-Z0-9]*$`.
- Collection, singleton and reference set names share one namespace: a name
  MUST NOT be used twice, and two names MUST NOT differ only in case, because they are one
  folder on macOS and Windows.
- These names are reserved and MUST NOT name a collection or a singleton:
  `collections`, `singletons`, `protocolVersion`, `generatedBy`, `references`,
  `media`.
- A block name MUST match the same pattern, and MUST NOT be a tag of Markdoc:
  `else`, `if`, `partial`, `slot`, `table`. Blocks have a namespace of their
  own: a block and a collection can have the same name.

### 1.2 Paths

A path in the content is relative to the content root and uses `/`. A path
MUST NOT contain an empty segment, `.`, `..` or `.git` (in any case), a `\`,
a control character, or a drive letter. A reader MUST refuse such a path.

### 1.3 IDs

An entry's ID is the name of its folder. It MUST match
`^[a-z0-9]+(?:-[a-z0-9]+)*$`, and SHOULD be at most 96 characters. A folder
whose name is not an ID is not an entry, and a reader MUST ignore it. The
first `id()` field among a collection's own fields holds the same value; on
read, the folder name wins.

## 2. An entry

An entry of a collection and a singleton are stored the same way: a folder
with a file `index.json`. A folder without `index.json` is not an entry. Other
files in the folder of an entry are data of the website: a writer MUST keep
them, and MUST move them with the entry when its ID changes.

```text
posts/
├── _order.json
├── hello-world/
│   ├── index.json        the structured fields
│   └── body.mdoc         one file for each rich-text field
└── second-post/
    └── index.json
site/
└── index.json            a singleton
```

### 2.1 `index.json`

- It MUST be a JSON object, encoded in UTF-8.
- A writer MUST write it with an indent of two spaces and a final newline, as
  `JSON.stringify(value, null, 2) + "\n"` does.
- A writer MUST write the declared fields in the order of the model, then the
  keys that the model does not declare (section 8), in their stored order. So
  the same content always gives the same bytes.
- A rich-text field is never a key of `index.json` (section 3).
- A writer MUST write every declared field, with its empty value when it holds
  nothing (section 4).

`posts/hello-world/index.json`:

```json
{
  "title": "Hello, world",
  "id": "hello-world",
  "publishDate": "2026-10-14",
  "cover": {
    "path": "/media/posts/hello-world/cover.jpg",
    "alt": "A desk by a window"
  },
  "tags": [
    "news"
  ]
}
```

`posts/second-post/index.json`, with empty values:

```json
{
  "title": "Second post",
  "id": "second-post",
  "publishDate": null,
  "cover": null,
  "tags": []
}
```

`site/index.json`, a singleton:

```json
{
  "name": "Example",
  "live": true,
  "logo": {
    "path": "/media/logo.png"
  }
}
```

## 3. Rich text

- A rich-text field is stored as Markdoc, in a file beside `index.json`.
- The file name is the field's path, with `.` between the segments, and
  `.mdoc` at the end: `body.mdoc`, `seo.intro.mdoc`.
- Inside a repeater or a list of blocks, the segment for a row or a block is
  its key (sections 5 and 5.2), not its number: `sections.k7f3a9.text.mdoc`.
- A writer MUST write the text without leading or trailing white space, and
  with one final newline. An empty field MUST have no file.
- A reader MUST read a missing file as an empty field (`null`).

`posts/hello-world/body.mdoc`:

```markdoc
The first post. It has **bold** text and [a link](/media/price-list.pdf).
```

### 3.1 The Markdoc that the editor keeps

The editor shows and edits this subset of Markdoc: paragraphs, line breaks,
**bold**, *italic*, ~~strikethrough~~, inline code, links, headings,
block quotes, horizontal rules, code blocks, bullet and numbered lists, tables
with a header row and one line of text in each cell, and images on a line of
their own. A link and an image can have a title: `[text](/about "Title")`.

A field can also permit blocks (section 3.3). A document with anything else,
such as another tag (`{% … %}`), a variable, HTML, a
comment, front matter, an annotation (`{% .class %}`), a title with a line break or a tag,
aligned table columns, an image inside a line of text or a list, or Markdoc
that does not parse, MUST NOT be changed by the editor: it shows it read-only.
A website MAY render more of Markdoc than the editor edits.

### 3.2 Links and images in rich text

A link or image target is one of:

- the path of a file in the media library, as section 6 writes it:
  `/media/price-list.pdf`;
- an address on the web, another scheme such as `mailto:`, or an anchor
  (`#…`). These are not content.

An image without one of these forms, such as `house.jpg`, is an error. Any
other target with a leading `/`, such as `/about`, is an address on the
website, and not content.

### 3.3 Blocks in rich text

A `richText()` field can name blocks of the model (section 9) that it permits.
In the file, a block is a Markdoc tag with the name of the block.

- A block MUST be on lines of its own between the paragraphs. It MUST NOT be in
  a line of text, a list, a quote, a table or another tag.
- Each value of the block is an attribute with the key of its field. A value has
  the form of section 4, as Markdoc writes it: a list as `[1, 2]`, and an object
  as `{path: "/media/a.jpg", alt: "A"}`. In a text, `\"`, `\\` and `\n` stand for a
  quote, a backslash and a line break.
- The value of the block's `richText()` field is the text between the tags,
  without blank lines at its ends. The indentation of its first line is part of
  it. A block without such a text closes itself: `/%}`.
- A writer MUST leave out an empty value: `null`, `false`, an empty text, an
  empty list, and an object without values. A reader MUST read a missing value
  as the empty value of the field.
- A writer MUST write the values in the order of the model, then the attributes
  that the model does not declare. One attribute is on the line of the name.
  With more, each one is on a line of its own, after three spaces.
- A block in rich text has one value for each field, also for a field with
  `localized`: the text itself has a language.
- A block with more than one `richText()` field, or with one in an object or in
  a repeater, MUST NOT be permitted in rich text. This is also true for a block
  with a field whose key starts with `true`, `false` or `null`: Markdoc reads
  these as values.
- A value MUST be plain, not a Markdoc variable or function. A writer MUST NOT
  change a tag with something that the block has no field for, such as a text
  between the tags of a block without a `richText()` field.
- A field that permits blocks MUST be in a collection, in a singleton, or in an
  object of one. It MUST NOT be in a repeater or in a block.
- A saved draft MAY hold a block that breaks these rules; Publish, `mica check`
  and the build of the website refuse it. A tag that is not a permitted block
  is not an error: a website MAY have tags of its own.

`posts/hello/index.json`:

```json
{
  "title": "Hello",
  "id": "hello"
}
```

`posts/hello/body.mdoc`:

```markdoc
We build houses in the valley.

{% quote
   text="They built our house in \"ten\" months.\nWe would do it again."
   name="Anna Vogt"
   photo={path: "/media/posts/hello/anna.jpg", alt: null} /%}

{% callout tone="info" %}
Book a time **before** you visit.
{% /callout %}
```

## 4. Field values

| Field | JSON value | Empty value | Example |
| --- | --- | --- | --- |
| `text()` | string | `null` | `"Hello, world"` |
| `textarea()` | string, with `\n` | `null` | `"Who we are."` |
| `richText()` | a `.mdoc` file (section 3) | no file | |
| `number()` | number | `null` | `2019` |
| `boolean()` | `true` or `false` | `false` | `true` |
| `date()` | `"YYYY-MM-DD"` | `null` | `"2026-10-14"` |
| `date({ includeTime: true })` | ISO 8601 with its offset | `null` | `"2026-10-14T09:30:00+02:00"` |
| `email()` | string, lower case | `null` | `"hello@example.com"` |
| `url()` | `http://` or `https://` URL | `null` | `"https://example.com"` |
| `id()` | ID (section 1.3) | `null`; never in a collection's own fields | `"hello-world"` |
| `select()` | one `value` of the options | `null` | `"page"` |
| `select({ multiple: true })` | list of `value`s | `[]` | `["buyers", "press"]` |
| `relation()` | ID of an entry | `null` | `"contact"` |
| `relation({ multiple: true })` | list of IDs | `[]` | `["contact"]` |
| `media()` | media value (section 6) | `null` | `{ "path": "/media/cover.jpg" }` |
| `media({ multiple: true })` | list of media values | `[]` | |
| `media({ alt })` | media value with `"alt"`: text or `null` | `null` | `{ "path": "/media/cover.jpg", "alt": "The house from the street" }` |
| `color()` | `#rgb`, `#rrggbb` or `#rrggbbaa` | `null` | `"#17694f"` |
| `location()` | GeoJSON Feature with a Point (section 4.1) | `null` | section 4.1 |
| `tags()` | list of strings | `[]` | `["news"]` |
| `object()` | object of its fields | an object of empty values | section 5 |
| `repeater()` | list of rows (section 5) | `[]` | section 5 |
| `blocks()` | list of blocks (section 5.2) | `[]` | section 5.2 |
| a field with `localized` | object with one value for each locale (section 5.1) | an object of empty values | `{ "de": "Über uns", "en": null }` |

- A reader MUST read a missing value as the empty value. It MUST NOT use the
  field's `default`: a default fills only a new entry, and a singleton that
  has no file yet.
- A writer MUST NOT store a value outside these types, lengths and ranges. A
  saved draft MAY leave a `required` field empty; Publish refuses it.

### 4.1 Places

A place is a GeoJSON Feature ([RFC 7946](https://www.rfc-editor.org/rfc/rfc7946))
with a Point geometry:

```json
{
  "type": "Feature",
  "geometry": {
    "type": "Point",
    "coordinates": [
      8.5417,
      47.3769
    ]
  },
  "properties": {
    "zoom": 15
  }
}
```

- `coordinates` has two numbers: the longitude (-180 to 180), then the
  latitude (-90 to 90).
- `properties` MUST be an object. It is `{}` when it has no data. `zoom`
  (0 to 22) is the zoom of a map that shows the place. A reader MUST NOT refuse
  another property, and a writer MUST keep it.
- Mica drops any other key of the Feature or of its geometry, such as `id` or
  `bbox`, on the next save.
- A writer MUST write the keys in this order, with `zoom` first in `properties`.

## 5. Objects and repeaters

An object is a JSON object of its fields, with the rules of section 2.1. A
repeater is a list of such objects, one for each row.

A row of a repeater whose fields hold rich text, at any depth, MUST have a key
as its first property: `"_key"`, a letter and then 3 to 15 lower-case letters
or digits (`^[a-z][a-z0-9]{3,15}$`). The key names the row's `.mdoc` files, so
a new order of the rows changes only `index.json`. Keys MUST be unique within
one repeater. A writer MUST give a row without a valid or unique key a new one,
and MUST keep an existing key. A row without rich text has no key. A website
does not get the key.

`pages/about/index.json`:

```json
{
  "title": "About us",
  "id": "about",
  "seo": {
    "description": "Who we are."
  },
  "sections": [
    {
      "_key": "kintro",
      "heading": "Who we are"
    },
    {
      "_key": "k7f3a9",
      "heading": "How we work"
    }
  ],
  "facts": [
    {
      "label": "Founded",
      "value": 2019
    },
    {
      "label": "People",
      "value": 12
    }
  ],
  "kind": "page",
  "audiences": [
    "buyers",
    "press"
  ],
  "related": [
    "contact"
  ],
  "accent": "#17694f",
  "place": {
    "type": "Feature",
    "geometry": {
      "type": "Point",
      "coordinates": [
        8.5417,
        47.3769
      ]
    },
    "properties": {}
  },
  "contact": "hello@example.com",
  "website": "https://example.com"
}
```

`pages/about/seo.intro.mdoc`:

```markdoc
We build *small* websites.
```

`pages/about/sections.kintro.text.mdoc`:

```markdoc
A team of twelve.
```

`pages/about/sections.k7f3a9.text.mdoc`:

```markdoc
- Plan
- Build
- Look after it
```

`pages/contact/index.json`, with empty values:

```json
{
  "title": "Contact",
  "id": "contact",
  "seo": {
    "description": null
  },
  "sections": [],
  "facts": [],
  "kind": null,
  "audiences": [],
  "related": [],
  "accent": null,
  "place": null,
  "contact": null,
  "website": null
}
```

### 5.1 Localized fields

A field with the option `localized` has a value for each locale of the site
(section 9). It is stored as an object with one key for each locale: the
default locale first, then the other locales in the order of `locales`. Each value follows the rules of the field's kind. A rich-text
field has one file for each locale, with the locale as the last segment of its
path: `body.de.mdoc`, `sections.k7f3a9.text.en.mdoc`.

```json
{
  "id": "about",
  "title": { "de": "Über uns", "en": "About us", "fr": null }
}
```

- `required` and `default` apply to the value of the default locale only.
- A writer MUST NOT write a fallback value into a locale that has none: the
  file holds only the values that an editor gave.
- An `object()`, a `repeater()`, a `blocks()` and the ID field of a collection
  MUST NOT have `localized`. Their fields can. A localized `id()` MUST NOT have `from`.
- The values of a localized `id()` at the top level of a collection MUST
  differ between the entries in each locale, with the fallback that the
  website uses. A checker reports a value that another entry has.

### 5.2 Blocks

A `blocks()` field is a list of blocks, whose fields can differ. The model
defines each block one time (section 9), and the field names the blocks that
it permits. An item of the list is a JSON object with these keys, in this
order:

1. `"_key"`: a key with the rules of section 5. Each item has one, also
   without rich text: a moved block stays the same block.
2. `"_block"`: the name of the block.
3. the values of the block's fields, with the rules of section 2.1.

- All languages have the same blocks in the same order. The fields of a block
  can have `localized` (section 5.1).
- A `blocks()` field MUST be in a collection, in a singleton, or in an object
  of one. It MUST NOT be in a repeater or in a block.
- A writer MUST keep an item whose block the field does not permit as it is,
  with its `.mdoc` files, until an editor removes it. A saved draft MAY hold
  such an item; Publish, `mica check` and the build of the website refuse it.
- A website gets `_block`, but not the key.

`pages/home/index.json`:

```json
{
  "title": "Home",
  "id": "home",
  "parts": [
    {
      "_key": "kintro",
      "_block": "imageText",
      "heading": {
        "de": "Über uns",
        "en": "About us"
      },
      "image": {
        "path": "/media/house.jpg",
        "alt": "The house"
      },
      "layout": "left"
    },
    {
      "_key": "k7f3a9",
      "_block": "quote",
      "name": "Anna Vogt"
    }
  ],
  "footer": {
    "parts": [
      {
        "_key": "k2m8x4",
        "_block": "teaser",
        "page": "about"
      }
    ]
  }
}
```

`pages/home/parts.k7f3a9.text.mdoc`:

```markdoc
They built our house in **ten months**.
```

`pages/about/index.json`, with empty values:

```json
{
  "title": "About us",
  "id": "about",
  "parts": [],
  "footer": {
    "parts": []
  }
}
```

## 6. Media

- Each file that a field uses is in the **media library**: the folder `media/`
  at the content root, with folders in it.
- A new file goes directly into `media/`, or into the folder that the editor
  opened. When the library has a folder for the collection or the singleton,
  an upload from a form goes into `media/<collection>/<id>/` or
  `media/<singleton>/`. This is only the place of a new file: any field can use
  any file, and a change of an ID does not move media.
- A name of a file SHOULD be lower case, with `-` between words. A folder SHOULD
  have at most 1,000 files.
- A writer SHOULD NOT store a file whose bytes the library already has.
- A media value is a JSON object. A plain path is not a media value.
- A file in the content repository has these keys, in this order:
  - `"path"` (required);
  - `"alt"`: text or `null`. A field with the `alt` option always writes it.
    Another field writes it only when the value has an alt text;
  - `"properties"`: an object of the site's own data. A writer keeps it, and
    leaves the key out when the object is empty.
- A `"path"` starts with `/media/` and follows section 1.2:
  `"/media/projects/house.jpg"`. A reader MUST refuse any other form.
- A file at a media provider has no `"path"`. It has these keys, in this order:
  `"provider"` and `"id"` (required), `"alt"`, `"url"` and `"type"` (required:
  the address of the file and its MIME type), `"width"`, `"height"` and
  `"properties"`. The key `"provider"` tells the two shapes apart. A reader
  MUST refuse a provider that it does not know.

  ```json
  {
    "provider": "acme-dam",
    "id": "a1b2",
    "alt": "The harbour at night",
    "url": "https://cdn.example/a1b2.jpg",
    "type": "image/jpeg",
    "width": 2400,
    "height": 1600
  }
  ```

- A writer writes only the keys of this section. It drops any other key of a
  media value.
- The value has the same form for every file type. Which types a field takes
  is the `accept` option of its model, not a part of the stored value.

## 7. The order of a collection

Without `_order.json`, the entries are in the order of their IDs, by UTF-16
code unit, as Git lists files. `_order.json` MUST be a JSON array of IDs:

`posts/_order.json`:

```json
[
  "second-post",
  "hello-world"
]
```

A reader MUST put the listed IDs first, in their order, and MUST then put
the other entries in the order of their IDs. A listed ID without an entry
MUST be ignored. A file that is not a JSON array is an error.

## 8. What the model does not declare

A writer MUST keep, and a reader MUST NOT give to a website:

- a key of `index.json`, of an object, of a block, or of a row with a key, that
  the model does not declare;
- a `.mdoc` file whose path does not lead to a rich-text field of the model.

A writer MAY drop a key in a row without a key, because such a row has no
identity when the order changes. A writer MUST delete a `.mdoc` file that the
model declares when the field is empty or its row or block is gone. When an entry gets
a new ID, a writer MUST move every file of its folder.

`team/anna-vogt/index.json`, where the model has no `phone`:

```json
{
  "name": "Anna Vogt",
  "id": "anna-vogt",
  "role": "Lead",
  "phone": "+41 44 000 00 00"
}
```

`team/anna-vogt/bio.mdoc`, where the model has no `bio`:

```markdoc
Content for a field that a newer model adds.
```

## 9. The manifest

`.mica/schema.json` is the model as data, written by `@micacms/astro`. It is a
JSON object with:

- `protocolVersion`: `1`.
- `contentVersion`: the version of this format that the content has
  (section 10). A manifest without it has version 1, or the format of a Mica
  before 0.17.
- `generatedBy`: the package that wrote it, without a version.
- `collections` and `singletons`: objects of the definitions, by name.
- `locales` and `defaultLocale`: only when the site has locales. `locales` is
  a list of codes: 2 to 8 letters, then optional parts of a hyphen and 1 to 8
  letters or digits, such as `de`, `en-us` or `pt-BR`. No two codes differ
  only in case.
- `fallback`: only when a locale falls back to another one before the default
  locale, such as `{ "de-ch": "de" }`.
- `prefixDefaultLocale`: `true` only when the default locale has its prefix in
  an address with `{locale}`, as in Astro's `i18n.routing`. Absent means
  `false`.
- `label`: only when the model names the site: the website's name in the
  editor.
- `groups`: only when the model groups the editor's menu. A list of objects,
  each with `label` and `items`, the names of collections and singletons. No
  name is there twice.
- `references`: the reference sets, by name, only when the model has any. Each
  has `label`, `file` (the website's file, from the Astro project root), and
  optionally `id` and `title` (the keys of an item).
- `blocks`: the blocks, by name, only when the model has any. Each has `label`
  and `fields`, and optionally `description` and the parts of its card in the
  editor: `icon`, `titleField`, `summaryFields` (a list) and `thumbnailField`.
  The last three name fields of the block. A `blocks()` field (section 5.2)
  and a `richText()` field (section 3.3) name their permitted blocks in the
  list `blocks`.
- `plugins`: only when the model names a plugin. A list of items, each with
  `name` (lower-case letters, digits and `-`, starting with a letter, unique
  in the list), `package` (an npm package name) and optionally `options` (a
  JSON object) and `collections` (the names of collections of the model that
  the plugin reads), and no other key. This key is experimental: it can change in a
  minor version.

A definition keeps every field option as the model gives it, also an option
that changes only the editor, for example `"map": "liberty"` on a
`location` field. A localized field is in its stored form: an `object` with
the option `localized` and one field for each locale, and `required` and
`default` on the field of the default locale.

A reader MUST refuse a file without `protocolVersion`, `generatedBy`,
`collections` or `singletons`, and a `protocolVersion` above the one it knows.
A writer MUST NOT change the content of a website with a `contentVersion` that
is not its own. `protocolVersion` changes only when an older reader
would misread a newer manifest. A field kind or a field option that a reader
does not know MUST make its collection or singleton read-only for that reader:
an option can change what is stored. In a block, it makes each collection and
singleton that uses the block read-only. A reader MUST leave out a part of a block's card that it cannot
use, such as an icon that it does not know, and still read the model.

A reader MUST ignore a top-level key that it does not know. A reader MUST
leave out `label` or `groups` that it cannot use, and still read the model. A reader MUST
leave out a plugin item that it cannot read, such as an item with another key,
and the second item with the same `name`, and still read the model. A plugin
that the reader has not loaded makes only the parts that need it read-only: a
field kind that the reader does not know.

### 9.1 The index of a reference set

A reference set is data of the website that Mica never edits, such as place
names. A `relation()` names it in `collection` as it names a collection, and
stores the item's `id`. `.mica/references/<name>.json` is a JSON list of
`{ "id": …, "title": … }`, both strings, one item on each line:

```json
[
  {"id":"toedi","title":"Tödi"},
  {"id":"piz-palue","title":"Piz Palü"}
]
```

A reader checks a relation to a reference set against this index, never
against the website's file. A missing index is an error of the content, not of
each relation.

## 10. Versions of this format

This is version 1, and the manifest names it in `contentVersion`. A change that makes a reader of version 1 misread content
is a new major version of Mica. Before 1.0, a minor version can change the
format.
