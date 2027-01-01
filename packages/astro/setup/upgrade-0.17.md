# Update a site from Mica 0.16 to 0.17 or later

For a coding agent, or a developer, with a project that uses Mica 0.16. You can
go to the newest version directly: no version after 0.17 needs a change. If the
project has an older version, read the "Breaking" sections of the
[changelog](https://github.com/micacms/mica/blob/main/CHANGELOG.md) up to 0.16
first.

Version 0.17 changes four things that a project must follow:

| What | In 0.16 | In 0.17 |
| --- | --- | --- |
| The place of media | In the folder of each entry: `content/tours/ridge/media/top.jpg`, with the path `media/top.jpg` | In one media library: `content/media/tours/ridge/top.jpg`, with the path `/media/tours/ridge/top.jpg` |
| The value of a `media()` field in the content | A path, or `{ path, alt }` with the option `alt` | `{ "path": … }`, or `{ "path": …, "alt": … }` |
| The value of a `media()` field on the website | The image or the path itself, or an object with the option `alt` | `{ src, alt }` for an image, `{ path, alt }` for another file. Without a text, `alt` is `""` for an image |
| A place | `coordinates()`, stored as `{ lat, lng }` | `location()`, stored as a GeoJSON Feature |

A script changes the content. You change the model, the code and the settings.
Version 0.17 also has new features, such as blocks and plugins. The site needs
none of them for the update: step 8 shows them.

The commands use `content` as the content root, and npm. Use the project's own
folder and package manager if they are others.

Do not commit, push or deploy unless the user asks you to.

## 1. Prepare

- If the site has a self-hosted Mica: ask the user to publish or discard all
  drafts there, and to tell the editors not to work until step 7. A draft that
  is made in this time can conflict with the update.
- Get the newest content (`git pull`), and check that the working tree is clean
  (`git status`). If it is not, ask the user to commit or stash first.
- With Git LFS, get the files: `git lfs pull`.
- Ask the user whether to work on a new branch, and make it if they agree.
- Build the website with the versions that it has now, and copy the result to a
  temporary directory outside the project. Step 6 compares with it.
- Then update all `@micacms/*` packages to the same version, the newest one.
  `astro sync`, `mica check` and the build show errors until step 4 is done.

## 2. Change the content

Look at the changes first. This command changes nothing:

```bash
node node_modules/@micacms/astro/setup/upgrade-0.17.mjs content
```

It prints:

- `move`: a file goes to a new place;
- `merge`: a file has the same bytes as another one, and is replaced by it. The
  file with the shortest name stays;
- the number of paths and of places that change;
- for a site with fewer than 100 files, that it needs no folders;
- `stays`: a file beside an entry that no content names. It stays where it is,
  and Mica does not show it. If no code uses it either, tell the user its name.
  Do not delete it yourself.

**Folders or no folders.** The script makes a folder for each entry, such as
`content/media/tours/ridge/`. A small site is clearer without them: all files are
then on one page in the editor. When the site has fewer than 100 files and will
not grow much, recommend this to the user, and ask. With `--flat` in both
commands, the files go directly into `content/media/`. When entries use one name
for different files, such as `cover.jpg`, each file gets the ID of its entry:
`ridge-cover.jpg`. Mica puts new files there too. With folders, a new file of a
tour goes into the folder of that tour when the library has a folder for tours.
Else it goes directly into `content/media/`.

Then do it, with `--flat` if the user agreed:

```bash
node node_modules/@micacms/astro/setup/upgrade-0.17.mjs content --write
```

A line with `twice` names a list, such as a gallery, that now shows one file two
times, because its two files have the same bytes. Ask the user whether to remove
one.

If the script stops with an error, nothing is lost: it deletes the old files
last. Tell the user the error, correct its cause, and run the script again. To
go back to the start, ask the user first, then use `git restore .` and
`git clean -fd` in the content root.

## 3. Change the model

In `src/mica.ts`, change each `coordinates()` to `location()`, also in the
import. The options stay the same. Then write the new model:

```bash
npx astro sync
npx mica check
```

`mica check` must have 0 errors. An error at a media field usually means that its
file was missing before the update too, because the script changes only paths to
files that exist: ask the user.

## 4. Change the code

Run `npx astro check`. It finds each place in `.astro` and `.ts` files that uses
a value in its old form. If the project does not have `@astrojs/check`, ask the
user whether to add it. Without it, and for `.js` files, search the code for each
media field and each place of the model.

| Before | After |
| --- | --- |
| `<Image src={logo} alt="Mira Solberg" />` | `<Image src={logo.src} alt="Mira Solberg" />` |
| `getImage({ src: settings.logo })` | `getImage({ src: settings.logo.src })` |
| `settings.defaultImage ?? null` | `settings.defaultImage?.src ?? null` |
| `downloads.map((path) => …)` | `downloads.map(({ path }) => …)` |
| `` `/files/${path}` `` | `` `/files${path}` ``: the path starts with `/media/` now |
| `place.lat`, `place.lng` | `latitude`, `longitude` of `coordinatesOf(place)`, from `@micacms/core` |
| `place.zoom` | `place.properties.zoom` |
| The types `Coordinates`, `MediaWithAlt` | `LocationValue`, `MediaFileValue` |

A field with the option `alt` is `{ src, alt }` or `{ path, alt }` in both
versions. `<LocationMap>`, `mapView` and `mediaFile` take the new values without
a change.

**The type check does not find everything, and the rest fails without an error:**
an image is missing, a list is empty, or a place is `NaN`. Search all packages of
the project, also scripts, tests and command-line tools, and tell the user what
you find:

- Code that reads the content files itself, and not with `getCollection()`:
  `index.json`, `JSON.parse`, `readFile`, `import.meta.glob`. It gets the new
  forms, and its type is often `any` or `unknown`.
- A place in its old form: `.lat`, `.lng`, and each name of a place field.
- A path in a text: `/media/`, `path.join`, and scripts that write files into
  `content/`.
- Sample data in tests. With the old form in it, the tests pass and the website
  is wrong. Change the sample data first.

- Code that reads a file that a **field** names must take the path from the
  field. In a route such as `src/pages/files/[...path].ts`, a parameter has no
  `/` at its start: `path.slice(1)`. With `import.meta.glob("/content/media/**")`,
  the key of the file is `/content` and the path.
- Code that finds a file **by the ID of the entry**, with no field that names
  it, does not change. The script left these files in their folders.
- A script that writes entries must write the new forms.

**The address of a file to download changes** when the website makes it from the
path: `/files/news/fair/media/plan.pdf` becomes
`/files/media/news/fair/plan.pdf`. Tell the user. If other websites or emails can
link to such a file, propose redirects from the old addresses.

## 5. Change the settings

- `.gitattributes`: a Git LFS pattern such as `content/**/media/**` includes
  `content/media/` too. Check it with
  `git check-attr filter content/media/<a file>`, which must show `lfs`. If it
  does not, add a pattern for `content/media/**`.
- A cache, a CI job or an ignore file that names the old folders needs the new
  one.
- Instructions for agents that call the MCP tool `upload_media`: the input
  `folder` replaces `directory`.
- A self-hosted Mica: in `compose.yml`, set the new version for each Mica image,
  also for the image of the live preview, and `mem_limit: 768m` for Mica. A
  higher limit can stay. Mica now makes small previews of images, which need more
  memory, and up to 200 MB in the data volume for 5,000 photos.

## 6. Check

```bash
npx astro sync
npx mica check
npx astro check
npx astro build
```

- `mica check` must have 0 errors. Read its warnings too: an image that "is not
  in the media library" must be in `public/`. If it warns that a folder has more
  than 1,000 files, propose subfolders to the user.
- Compare the new build with the copy from step 1: the same pages, and the same
  number of images on some pages with many images. Compare also what code makes
  from the content files, such as share images, JSON files, feeds and maps. The names of the images in
  `_astro/` can differ. Look at a page with a gallery, one with an image in its
  text, one with a map, and one with a file to download.
- With `micaPreview()` in `astro.config`, the build has one new public file,
  `/mica.json`, with the commit of the content and nothing else.
- `git status` after `git add -A` shows the files as renamed. If it shows new
  files with their full size and the project uses Git LFS, step 5 is not done.

## 7. Publish

Put the content, the code, the settings and the new versions into one commit, if
they are in one repository. If the content is in a repository of its own, push
both at the same time.

For a self-hosted Mica: stop it, push the commit, and start the new version of
the image. Then ask the user to open one entry with a gallery and one with a
place, and to tell the editors that they can work again. The first start prepares
the previews of all images in the background, for some minutes on a large site.

Then report to the user: what you changed, which decisions the user made, which
addresses changed, and the results of the checks.

## 8. Show the new features

Do this after the update works. Tell the user in a few sentences what is new,
and name the places in this site where it helps. Add a feature only when the
user asks for it, in a change of its own.

These work without a change of the site: folders in the Media view, a move or a
new name of a file that corrects each page that uses it, the list of the places
that use a file, and small previews of images.

### Blocks

Editors put a page together from parts that you define, such as a quote, an image
with text, or a call to action. Look for these places in the site:

| In the site now | With 0.17 |
| --- | --- |
| A page with many optional fields, or a `select()` that chooses the kind of a section | A `blocks()` field: a list of parts whose fields can differ |
| A `repeater()` whose rows do not all use the same fields | A `blocks()` field. The content changes too: each row in `index.json` gets a `_block` with the name of its block |
| An article that needs a quote or a callout between its paragraphs | `richText({ blocks: ["quote"] })`, shown with `<RichText>` in place of `renderRichText` |

Keep a `repeater()` when all its items have the same fields. For each block, the
site needs a definition in `blocks` of `defineSite()` and a component. The
options are in `node_modules/@micacms/astro/setup/reference.md`, and
[Build a page from blocks](https://mica.build/docs/page-blocks/) has a full
example.

### The iPhone app (public beta)

A person can change texts and photos on an iPhone, also without a network, and
publish them. The app opens the repository on github.com or gitlab.com directly,
and needs no Mica server. It can edit only the content of a site with Mica 0.18
or newer, so after the update to the newest version the site is ready for it.

Ask the user whether somebody wants to edit on an iPhone. If yes, follow "Offer
the iPhone app" in `node_modules/@micacms/astro/setup/finish.md`. Tell the user
before they decide that the app can change the whole repository, and that Publish
goes to the real website. [Mica on the iPhone](https://mica.build/docs/iphone/)
has the details.

### Plugins (experimental)

A plugin is an npm package that adds a feature to Mica. The first one is a spell
check, `@micacms/plugin-spellcheck`: the editor underlines the words that no
dictionary has, and proposes others. It never stops a save or Publish.

Tell the user this before they decide:

- The plugin contract can change in a minor version. Pin the exact version.
- A plugin runs with the rights of Mica, which include its tokens and secrets.
  Install only a plugin that the user trusts.
- The local editor needs only the package in the project and its name in
  `plugins` of `defineSite()`. A self-hosted Mica also needs an image of its own
  with the plugin in it, and `MICA_PLUGINS`.
- The spell check needs about 150 MB of memory for each language. Raise
  `mem_limit` for it, for example to `1200m` for two languages.

[Plugins](https://mica.build/docs/plugins/) has the steps and the options.
