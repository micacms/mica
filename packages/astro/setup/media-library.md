# Move the media of a site into the media library

For a project that uses Mica already, and whose entries have files in folders
of their own: `content/tours/ridge/media/top.jpg`, with the path
`media/top.jpg`. Mica reads media only from the media library,
`content/media/`: `content/media/tours/ridge/top.jpg`, with the path
`/media/tours/ridge/top.jpg`.

`npx mica check` shows whether a project needs this guide. It then reports
`must be a file in the media library`.

The commands use `content` as the content root. Use the project's own folder if
it is another one.

## 1. Prepare

- If the site has a self-hosted Mica: ask the user to publish or discard all
  drafts there, and to tell the editors not to work until step 6. A draft that
  is made in this time can conflict with the move.
- Get the newest content (`git pull`), and check that the working tree is clean
  (`git status`). If it is not, ask the user to commit or stash first.
- With Git LFS, get the files: `git lfs pull`.
- Ask the user whether to work on a new branch, and make it if they agree.
- Build the website with the versions that it has now, and copy the result to a
  temporary directory outside the project. Step 5 compares with it.
- Then update all `@micacms/*` packages to the same new version.

## 2. Find the code that uses the folders

Search the code of the website for each place that builds or reads a path of
media: `/media/`, `mediaFile(`, `import.meta.glob`, `readFile`, `path.join`, and
scripts that write files into `content/`. Tell the user what you find.

- Code that reads a file that a **field** names must take the path from the
  field: `{ src, alt }` for an image, and `{ path, alt }` for another file. The
  path now starts with `/media/`. A link such as `` `/files/${path}` `` becomes
  `` `/files${path}` ``. `mediaFile(site, path)` takes the new path.
- Code that finds a file **by the ID of the entry**, with no field that names
  it, does not change. The script leaves these files in their folders. Mica
  keeps them there, and does not show them.

## 3. Look at the changes first

```bash
node node_modules/@micacms/astro/setup/media-library.mjs content
```

This changes nothing. It prints:

- `move`: a file goes to a new place;
- `merge`: a file has the same bytes as another one, and is replaced by it;
- `twice`: a list, such as a gallery, then shows one file two times, because its
  two files have the same bytes. Ask the user whether to remove one;
- the number of files that no content names. They stay where they are. If code
  uses none of them either, tell the user. Do not delete them yourself.

Then do it:

```bash
node node_modules/@micacms/astro/setup/media-library.mjs content --write
```

If the script stops with an error, nothing is lost: it deletes the old files
last. Tell the user the error, correct its cause, and run the script again. To
go back to the start, ask the user first, then use `git restore .` and
`git clean -fd` in the content root.

## 4. Change the code and the settings

- Change the places from step 2.
- `.gitattributes`: a Git LFS pattern such as `content/**/media/**` includes
  `content/media/` too. Check it with
  `git check-attr filter content/media/<a file>`, which must show `lfs`. If it
  does not, add a pattern for `content/media/**`.
- A cache, a CI job or an ignore file that names the old folders needs the new
  one.

## 5. Check

```bash
npx astro sync
npx mica check
npx astro build
```

- `mica check` must have 0 errors. Read its warnings too: an image that "is not
  in the media library" must be in `public/`. If it warns that a folder has more than 1,000
  files, propose subfolders to the user.
- Compare the new build with the copy from step 1: the same pages, and the same
  number of images on some pages with many images. The names of the images in
  `_astro/` can differ. Look at a page with a gallery, one with an image in its
  text, and one with a file to download.
- `git status` after `git add -A` shows the files as renamed. If it shows new
  files with their full size and the project uses Git LFS, step 4 is not done.

## 6. Publish

Put the content, the code and the new versions into one commit, if they are in
one repository. If the content is in a repository of its own, push both at the
same time.

For a self-hosted Mica: stop it, push the commit, and start the new version of
the image. Then ask the user to open one entry with a gallery, and to tell the
editors that they can work again.
