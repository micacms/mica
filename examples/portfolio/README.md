# Mira Solberg

An example website: the portfolio of an illustrator who does not exist. It is a
complete Mica project, with a content model, content in English and German, and
Astro templates. It uses every kind of field and has no framework: one stylesheet
and a few components.

Read it, or copy it and make it yours. For a small start, use the
[starter](../starter/README.md).

All names, places and addresses are made up. [IMAGES.md](./IMAGES.md) says where
the pictures come from.

## Run it

Run `rush install` and `rush build` one time in the repository. Then:

```bash
cd examples/portfolio && rushx mica
```

The editor is on <http://localhost:3333>, with the website beside the form.
`rushx dev` starts only the website, and `rushx check` checks the content and the
templates.

## What is where

| File | What it is |
| --- | --- |
| `src/mica.ts` | The content model |
| `content/` | The content: JSON, Markdoc, and the pictures in `content/media/` |
| `content/.mica/` | The model and the reference data for the editor. The build writes them: commit them |
| `src/content.config.ts` | The model becomes Astro collections, beside one that Mica does not own |
| `src/lib/site.ts` | The entries in one language, in the order of the editor |
| `src/pages/` | The pages. English is at `/about/`, German at `/de/about/` |
| `src/components/Sections.astro` | The sections of a page: each block of the model has its look |
| `src/style.css` | The whole look of the website |

## Where to find a feature

| Feature | In the model | On the website |
| --- | --- | --- |
| Pages from blocks | `sections` of `home` and `pages` | `src/components/Sections.astro` |
| Blocks in a text | `projects.story`, `posts.text` | `src/components/Words.astro` |
| Two languages | `locales`, and `localized: true` on a field | `localize()` in `src/lib/site.ts` |
| Pictures with alt text | `projects.cover`, `projects.gallery` | `src/components/Card.astro`, `src/components/Gallery.astro` |
| A file to download | `talks.slides` | `src/pages/files/[...path].ts` |
| A place on a map | `talks.place` | `<LocationMap>` in `src/pages/[...locale]/talks/[id].astro` |
| A date with a time | `talks.start` | `dateIn()` in `src/lib/site.ts` |
| Relations | `projects.people`, `posts.related` | `chosen()` in `src/lib/site.ts` |
| Reference data | `projects.technique`, from `src/reference/techniques.json` | `techniqueIn()` in `src/lib/site.ts` |
| A colour that an editor chooses | `settings.colour`, `projects.colour` | `sheet()` in `src/lib/site.ts` |
| Rows | `settings.menu`, `settings.social` | `src/layouts/Page.astro` |
| An order by hand | `sortable` on `projects` and `pages`, in `_order.json` | `inEditorOrder` in `src/lib/site.ts` |
| Fields in a group that opens | `home.search` | `src/pages/[...locale]/index.astro` |
