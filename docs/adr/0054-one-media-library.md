# 54. All media are in one library with folders

**Status:** Accepted. Replaces the place of media in [14](0014-each-entry-is-a-folder.md) and in [18](0018-media-files.md), and the paths in [53](0053-blocks-in-rich-text.md).

## Context

Editors use one photo in many places: on the page of a tour, in a list and in an article. When each entry has its own files, the editor uploads the photo again for the second place, and the two copies then change apart. A file is also lost with the entry that had it first. A path from the folder of the entry has a different meaning in each entry, so a copied text shows another file or none.

Astro permits images beside an entry, but does not need them there: `image()` and the loaders take each path in the project.

## Decision

- Each file that a field uses is in `media/` at the content root. A path has one form, `/media/<folders>/<name>`, in `index.json`, in rich text, in a block, in the API and in Astro. Mica refuses another form.
- Mica chooses the folder of a new file: `media/<collection>/<id>/` for an upload from an entry, `media/<singleton>/` from a singleton, and `media/<year>/<month>/` for each other upload. So a folder stays small without work for the editor. A new entry without an ID uses `media/<collection>/`.
- The folder has no other meaning. Each field can use each file. A change of an ID and the deletion of an entry do not move or delete media.
- The library has a file once. An upload with the bytes of a file that is there gives that file, and the editor says so. Mica compares the hash only of files with the same size and type, so it needs no index.
- The picker shows the files of the open form first, then all others.
- Other files in the folder of an entry are data of the website, such as a map that a script draws. Mica keeps them and moves them with the entry, and does not show them.
- `mica check` warns about a folder with more than 1,000 files.
- A script in `@micacms/astro` moves the files of an existing site, and a guide for a coding agent describes the steps.

## Consequences

- An entry is not complete in one folder. To move one to another repository, copy its media too.
- After a change of an ID, the folder in `media/` has the name of the old ID.
- A file that nothing uses stays until an editor deletes it.
- A move of a file changes each document that uses it.
- The same bytes under a second name are not possible through Mica. A file that Git LFS did not download is not compared.
- Each commit writes a new tree for each folder in the path of a file. A folder of 5,000 files is a tree of about 310 kB for each change, and a folder of a month about 8 kB. That is why Mica makes folders.
- Mica cannot delete media while a part of the model is read-only, because a field that it does not know can use the file.
- Change this decision when: sites need rights for each folder, or more files than a Git repository can hold (then a media provider, [48](0048-media-values-and-providers.md)).
