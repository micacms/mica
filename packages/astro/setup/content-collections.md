# Move Astro content collections to Mica

For an Astro project whose content is in Astro content collections, usually
Markdown or MDX files with frontmatter. The setup file has already installed
the packages. The commands are in [reference.md](./reference.md#commands).

Mica stores content in its own format (JSON and Markdoc in `content/`), so the
entries are converted once. The website then reads them through
`micaCollections()`. Collections that Mica does not manage stay as they are.

## 1. Prepare

- If the setup changed the version of Astro, build the website before that and
  after it, and compare the two. Then a difference later comes from Mica.
- The Git working tree must be clean (`git status`), except for `package.json`
  and the lock file, which the installation of Mica changed. If it is not, ask
  the user to commit or stash first.
- Ask the user whether to work on a new branch, and make it if they agree.
- Build the website once, and copy two results to a temporary directory
  outside the project: the website, which step 8 compares with, and Astro's
  data store, which `mica import` reads in step 6. Astro writes the store
  again when the collections change, so this copy is the only one.

  ```bash
  npx astro build
  cp -r dist <temporary directory>/dist-before
  cp node_modules/.astro/data-store.json <temporary directory>/data-store-before.json
  ```

## 2. Make an inventory

Read `src/content.config.*` (or `src/content/config.*`), every page, layout and
endpoint that calls `getCollection`, `getEntry`, `render` or `reference`, and
the integrations in `astro.config.*`. For each collection, find:

- the loader and the files: `glob()` with `.md`, `.mdx`, `.json` or `.yaml`, or
  something else;
- the schema, field by field;
- the number of entries, and whether the ids have folders (`2024/hello`);
- what the bodies contain: plain Markdown, raw HTML, footnotes, MDX imports and
  components, images with relative paths;
- the pages, components and URLs that use the collection, and the lines that
  read each field;
- whether the site uses Tailwind CSS 4: a stylesheet with
  `@import "tailwindcss"`.

## 3. Propose, and wait for the approval

Before you write the model or change any file, show the user one proposal and
wait for a short approval or correction. The user must know what will change
on their website, and why, before anything changes. Write for a reader who is
new to Mica and may know little about Astro: plain words, short sentences, no
code. Map the fields with the table in step 4. Use this form:

```markdown
## What editors will manage

**Team** (2 entries): the people on the team page.
- Name — text, required
- Role — text, required
- Photo — an image, with its alt text right under it (required)
- Editors put the people in order by dragging them.

**Stays as it is:** <collections that stay in Astro, and why>

## What changes in the website's files

1. **The team photos' alt text moves into the photo field.** Editors then
   write it right under the photo, and Mica does not save a photo without it.
   In `TeamSection.astro`, two lines read the photo and its alt text in the
   new place. Visitors see no difference.
   Recommended. Other option: keep the alt text as its own field; then one
   line changes, which reads the photo in the new place.
2. …

## What cannot move as it is

- <each case from the list below, with the options>

Shall I go ahead like this? You can change any point.
```

List every change to a page, a component, a layout, a style or a config file,
one per item: what changes, in which file, whether visitors can see it
(normally not), your recommendation, and the other option. Only what you list
here may change later. The usual items:

- **Manual order.** If a collection has a number field that only sorts it,
  such as `order`: recommend that editors drag the entries into order. It is
  easier, and two entries cannot get the same place. The import turns the
  numbers into `_order.json` (`--order`), the field goes, and each page that
  sorts by it sorts with `inEditorOrder` from `@micacms/astro`: one changed
  line per page. Other option: keep the number field, with no page change.
- **Alt text.** If an image has its alt text in a separate field: recommend
  the image field with alt text (`media({ accept: "image", alt: "required" })`,
  `--map <collection>.<image>.alt=<field>`). Editors see it under the image,
  and Mica requires it. The page then reads `entry.data.<image>.src` and
  `.alt`, or `<Image {...entry.data.<image>} />`. Other option: keep the
  separate field. The page then changes only where it reads the image:
  `entry.data.<image>.src`. If the images have no alt text (`alt=""` in the
  template), ask: decorative images get `media({ accept: "image" })`, and for
  images that carry meaning, somebody writes the texts after the import.
- **Texts in the code.** The site title and other texts can be constants, such
  as in `src/consts.ts`. If editors should change them, propose a singleton.
  `mica import` does not move them: write `content/<singleton>/index.json`, and
  read it on the pages with `getEntry("<singleton>", "<singleton>")`.
- **Dates.** A date becomes text such as `2026-01-15`. Each page that formats
  or sorts it changes (step 7). Visitors see the same date.
- **Bodies.** The Markdown body becomes Markdoc: `<Content />` is replaced
  (step 7).
- **Tailwind CSS 4.** Tailwind reads every file of the project for class
  names, now also `src/mica.ts` and `content/`. A word in a text, such as
  "hidden", then becomes CSS, and the CSS changes when an editor changes a
  text. With Tailwind CSS 3, add `"!./src/mica.ts"` to `content` in
  `tailwind.config`. With Tailwind CSS 4, recommend excluding both, in the stylesheet with
  `@import "tailwindcss"`. The paths are from that file; for
  `src/styles/global.css`: `@source not "../mica.ts";` and
  `@source not "../../content";`. Visitors see no difference.

What cannot move as it is, with the options to propose:

- MDX components in a body. Markdoc does not run them. Options: a Markdoc tag
  that the website declares and renders, a block of the model that the rich
  text permits (`richText({ blocks: ["photo"] })`, which editors fill in a form),
  a field, or keep that collection in Astro. The import removes the `import`
  lines of `.mdx` files. Remove `export` lines too, and the text that refers to a
  component you drop.
- Raw HTML in a body. Markdoc does not render it. Options: Markdown (`<b>`
  becomes `**`), a Unicode character, a Markdoc tag, or remove it. Some tags
  have no Markdown form (`<sub>`, `<sup>`, `<kbd>`, `<mark>`). Do not change
  HTML inside code blocks or inline code: that is text.
- Footnotes (`[^1]`). Markdoc shows them as text. Options: a normal paragraph
  or a link. Remove the `[^1]` markers from the text too.
- Images in a body (`![](./photo.jpg)`). The editor shows an image on a line
  of its own, with its file in the media library, `content/media/`: move the
  file to `content/media/photo.jpg` and change the path to `/media/photo.jpg`.
  With folders for the entries (step 6), use `media/<collection>/<id>/`.
  An image inside a line of text makes the field read-only. Other options: a
  `media()` field or a `repeater()` with images. The pages pass the entry's
  data to `renderRichText`, which finds the images and lets Astro optimize them.
- Tables with aligned columns (`| :--- |`). The editor keeps them read-only.
  Remove the alignment, or keep the field read-only.
- Ids with folders, or ids that are not valid IDs. They become flat IDs, so the
  URL can change. Options: keep the URL with Astro `redirects`, or accept the
  new URL.
- Headings lose their `id`, unless the website sets `headingIds: true`, and code
  blocks lose their highlighting, unless the website adds it. See
  [reference.md](./reference.md#what-markdoc-renders-differently-from-astros-markdown).

Collections that only developers change, such as documentation in the
repository, can stay Astro collections: propose that where it fits.

Wait for the answer. Change the proposal until the user agrees.

## 4. Map the schema to the model

| Astro schema | Mica field |
| --- | --- |
| `z.string()` | `text()`, or `textarea()` for long plain text |
| `z.string().url()` / `.email()` | `url()` / `email()` |
| `z.number()` | `number()` |
| `z.boolean()` | `boolean()` |
| `z.date()`, `z.coerce.date()` | `date()` (stored as `"YYYY-MM-DD"`) |
| `z.enum([...])` | `select({ options })` |
| `z.array(z.enum([...]))` | `select({ multiple: true, options })` |
| `z.array(z.string())` | `tags()`, for a free list such as tags or keywords |
| `image()` | `media({ accept: "image", alt: "required" })`, or `media({ accept: "image" })` for a decorative image |
| `reference("authors")` | `relation({ collection: "authors" })` |
| `z.object({...})` | `object({ fields })` |
| `z.array(z.object({...}))` | `repeater({ fields })` |
| `.optional()` | the field without `required: true` |
| the Markdown body | `richText()`, usually named `body` |
| the entry id | an `id()` field |

Give the Mica collection the same name as the Astro collection, so that
`getCollection("blog")` in the pages keeps working. The names must be
lowerCamelCase.

## 5. Add the model

1. Run `npx mica init`. It keeps your `src/content.config.ts` and prints the
   lines to add.
2. Replace the starter model in `src/mica.ts` (`posts` and `site`) with the
   model the user agreed to.
3. In `src/content.config.ts`, remove the definitions of the collections that
   Mica now manages, and add `...micaCollections(site)`. Keep the others.
4. Run `npx astro sync`. It writes `content/.mica/schema.json`, which the
   import reads. The pages can fail now; step 7 fixes them.

## 6. Convert the entries

`mica import` reads the copy of the data store from step 1, where Astro keeps
every entry after its own loader and schema. Each field of the Mica model takes
the value with the same name. The command converts it to the stored form: a
date to `"YYYY-MM-DD"`, a reference to an ID, an `image()` path to a
copy in the media library, and the Markdown body to the rich-text field `body`.
It makes each ID from the entry id, and writes the files the way the editor does.

```bash
npx mica import --from <temporary directory>/data-store-before.json \
  --map blog.cover.alt=coverAlt --order team=order
```

- `--map <collection>.<field>=<key>` takes a field from another key. Use it
  when a name changed, for the alt text of an image (`blog.cover.alt=coverAlt`),
  and for a body that goes to a rich-text field with another name
  (`blog.content=@body`). `@id` is the Astro id, `@id.1` its first part and
  `@id.last` its last one: for `2024/hello`, `blog.id=@id.last` gives the ID
  `hello`, and `blog.year=@id.1` gives `2024` to a field `year`. With a `select()`
  for the year, `url: "/{year}/{id}"` keeps the old address. `--map` does not reach into the rows of a repeater.
- `--order <collection>=<field>` writes the manual order of a `sortable`
  collection from a number field, if the user chose that in step 3.
- `--collection <name>` imports only this collection. Use it more than once.
- `--images <dir>` names the directory of images that are not beside their entry,
  when the entries have only a file name. Paths in `public/` need no option.
- `--flat` puts all images directly into `content/media/`. Without it, each entry
  gets a folder, `content/media/<collection>/<id>/`. When the site has fewer than
  100 images and will not grow much, recommend `--flat` to the user, and ask:
  all images are then on one page in the editor. A name that is taken gets the ID
  of the entry: `ridge-cover.jpg`. New files follow the same order later.

The command lists every key it did not import, every id that gives the same
ID as another, and every image it did not find. Fix the model or add a
`--map`, delete the collection's directory in `content/`, and run it again.
Then make the changes to the bodies that the user decided in step 3 directly
in the `.mdoc` files, and run:

```bash
npx mica check
```

Read every warning: "Not read" means that an entry or a file is lost, and a
Markdoc warning means that some text does not render as before. "The editor shows
this text read-only" means that editors cannot change it: change what the
warning names, or tell the user. If you cannot
fix a warning, list it in the report with the reason. Keep the source files.
Do not delete anything in this step.

A script can change a component in the bodies into a block of the model. For
`<Photo src="a.jpg" caption="Text" />`, a block `photo` with the fields `image`
and `caption`, and the files in `content/media/blog/`:

```js
import { globSync, readFileSync, writeFileSync } from "node:fs";

for (const file of globSync("content/blog/*/body.mdoc")) {
  const text = readFileSync(file, "utf8");
  const changed = text.replace(
    /<Photo\s+src="([^"]+)"\s+caption="([^"]*)"\s*\/>/g,
    (_, src, caption) => `{% photo\n   image={path: "/media/blog/${src}"}\n   caption=${JSON.stringify(caption)} /%}`,
  );
  if (changed !== text) writeFileSync(file, changed);
}
```

If the import cannot express a conversion, for example a value that the model
splits into two fields, write a script for that part only, with `writeEntry`
from [reference.md](./reference.md#write-entries-with-a-script).

## 7. Change the pages

Make the changes that the user agreed to in step 3, and no others. If you find
a change that the proposal did not list, describe it to the user and wait for
an answer first. Look at every file from the inventory: pages, layouts,
components, stylesheets and endpoints such as `rss.xml.js`. See
[reference.md](./reference.md#render-the-content-in-astro).

- `render(entry)` and `<Content />` become
  `<div set:html={await renderRichText(entry.data.body, entry.data)} />`.
- A date was a `Date` and is now a `"YYYY-MM-DD"` string:
  - Format it in UTC. If a formatter is shared, check its other callers: a
    `Date` made in local time now shows the day before.
  - Sort with `b.data.pubDate.localeCompare(a.data.pubDate)`. Subtracting
    strings gives `NaN`, and the list is then not sorted, with no error.
  - Where an API needs a `Date`, such as the RSS `pubDate`, pass
    `new Date(entry.data.pubDate)`.
- An `image()` field was `ImageMetadata`. With `media({ accept: "image" })`,
  the value is `{ src, alt }`, where `src` is that `ImageMetadata`: use
  `entry.data.cover.src` where the page used `entry.data.cover`, and
  `entry.data.cover.alt` in place of the old alt-text field, or spread it:
  `<Image {...entry.data.cover} />`. See
  [reference.md](./reference.md#images).
- A reference was `{ collection, id }` and is now an ID:
  `related("authors", entry.data.author)` from `@micacms/astro/relations`.
- `entry.id` is the ID. If ids had folders, update the links, and add
  `redirects` in `astro.config` if the user wants the old URLs to keep working.
- A spread such as `{...post.data}` now also passes `_mica` and the new types.
  Pass the fields one by one.
- A layout or component typed with `CollectionEntry<"blog">["data"]` can also
  be used by a page that is not an entry, with the old types. Give it its own
  props type.

## 8. Compare the website

```bash
npx astro build
```

Compare `dist` with `dist-before` from step 1: the list of HTML files, and two
or three converted pages. Every page that is missing or new must have a
reason: a changed URL with a redirect, or a decision of the user. Expect these
differences, and tell the user about them:

- headings without `id` (without `headingIds`), and code blocks without
  highlighting;
- straight quotes in the bodies where Astro made curly ones;
- body images from `public/`, which Astro does not optimize;
- dates that showed the local day and now show the stored day, and times in
  `<time datetime>` and the RSS feed that are now midnight UTC.

## 9. Clean up

Ask the user before each of these:

- Delete the source files of the converted collections, and the images that
  are now copies in `content/`, unless another file still imports them.
- Remove integrations and dependencies that only the old collections needed,
  such as `@astrojs/mdx` when no MDX is left, and those that only the
  conversion needed. Change text in the content that describes what you
  removed.
- Delete the temporary directory with `dist-before` and the data store copy,
  and a conversion script if you wrote one.

Then run `npx mica check` and `npx astro build` once more.

## 10. Finish

Follow [finish.md](./finish.md). In the report, list each collection, the
number of entries before and after, and everything that changed or was not
converted.
