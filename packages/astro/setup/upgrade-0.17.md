# Update a site from Mica 0.16 to 0.17

For a coding agent, or a developer, with a project that uses Mica 0.16. If the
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
- Then update all `@micacms/*` packages to the same 0.17 version. `astro sync`,
  `mica check` and the build show errors until step 4 is done.

## 2. Change the content

Look at the changes first. This command changes nothing:

```bash
node node_modules/@micacms/astro/setup/upgrade-0.17.mjs content
```

It prints:

- `move`: a file goes to a new place;
- `merge`: a file has the same bytes as another one, and is replaced by it;
- the number of paths and of places that change;
- the number of files beside entries that no content names. They stay where they
  are, and Mica does not show them. If no code uses them either, tell the user.
  Do not delete them yourself.

Then do it:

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
| `<Image src={logo} alt="Harbor Lane" />` | `<Image src={logo.src} alt="Harbor Lane" />` |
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

The type check does not find a path in a text. Search the code for these too, and
tell the user what you find: `/media/`, `import.meta.glob`, `readFile`,
`path.join`, and scripts that write files into `content/`.

- Code that reads a file that a **field** names must take the path from the
  field. In a route such as `src/pages/files/[...path].ts`, a parameter has no
  `/` at its start: `path.slice(1)`.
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
  number of images on some pages with many images. The names of the images in
  `_astro/` can differ. Look at a page with a gallery, one with an image in its
  text, one with a map, and one with a file to download.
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

Your last message is the report: what you changed, which decisions the user made,
which addresses changed, and the results of the checks.
