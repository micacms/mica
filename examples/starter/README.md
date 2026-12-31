# Mica starter

A small Astro website with [Mica](https://mica.build), the editor for its content:
a home page and pages built from sections, posts with images, and a CI workflow
that checks the content. Light and dark, with one stylesheet and no framework.

## Start

```bash
npm create astro@latest my-website -- --template micacms/mica/examples/starter --install --no-git
cd my-website
git init -b main && git add -A && git commit -m "Start from the Mica starter"
```

Then start the editor. It also starts the website's dev server, for the live
preview:

```bash
npm run mica   # the editor, at http://localhost:6422, and the website, at http://localhost:4321
```

Open the home page in the editor and click a text in the preview: its field opens
in the form. A change saves by itself, and the page shows it. Then add a section.
Publish commits the change and pushes it. Before the first Publish, create an empty
repository on your Git host and push the starter's commit once:

```bash
git remote add origin <url>
git push -u origin main
```

## What is where

| File | What it does |
| --- | --- |
| `src/mica.ts` | The content model: the pages, the posts, the settings, and the sections of a page |
| `src/content.config.ts` | Makes Astro collections from the model |
| `content/` | The content, as JSON and Markdoc files, with the images in `content/media/` |
| `content/.mica/schema.json` | The model for the editor; the build writes it, commit it |
| `src/pages/` | The home page, one page per page, and one page per post |
| `src/components/Sections.astro` | Shows the sections of a page: each block of the model has a component |
| `src/styles.css` | The whole look of the website |
| `.github/workflows/check.yml` | `mica check` and the build, on every push |

## Next

- Change the colours in `src/styles.css`, and the texts in the editor.
- Add a field in `src/mica.ts`, run `npx astro sync`, and the editor shows it.
- Add a section of your own: a `block()` in `src/mica.ts`, its name in `sections`,
  and a component for it in `src/components/Sections.astro`.
- `npm run check` runs `mica check` and `astro check` together.
- A coding agent can edit the content: `.mcp.json` adds Mica to it, and `AGENTS.md`
  says how to work. The agent saves drafts; you publish them in the editor:
  https://mica.build/docs/agents/
- Let editors who are not developers edit with the self-hosted editor:
  https://mica.build/docs/self-hosting/
