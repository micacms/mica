# 54. All media are in one library with folders

**Status:** Accepted. Replaces the place of media in [14](0014-each-entry-is-a-folder.md) and in [18](0018-media-files.md), and the paths in [53](0053-blocks-in-rich-text.md).

## Context

Editors use one photo in many places: on the page of a tour, in a list and in an article. When each entry has its own files, the editor uploads the photo again for the second place, and the two copies then change apart. A file is also lost with the entry that had it first. A path from the folder of the entry has a different meaning in each entry, so a copied text shows another file or none.

Astro permits images beside an entry, but does not need them there: `image()` and the loaders take each path in the project.

## Decision

- Each file that a field uses is in `media/` at the content root. A path has one form, `/media/<folders>/<name>`, in `index.json`, in rich text, in a block, in the API and in Astro. Mica refuses another form.
- A new file goes into the folder that the editor opened. When none is open, it goes into `media/<collection>/<id>/` or `media/<singleton>/`, but only when the library has a folder for that collection or singleton already. Else it goes directly into `media/`. So Mica starts no folders by itself, and a site that has a folder for each entry keeps that order. The picker says where a new file goes.
- Mica does not follow the folder of the last file: a shared logo on a page would then draw the next photo into the folder of the logos.
- The folder has no other meaning. Each field can use each file. A change of an ID and the deletion of an entry do not move or delete media.
- The library has a file once. An upload with the bytes of a file that is there gives that file, and the editor says so. Mica compares the hash only of files with the same size and type, so it needs no index.
- The picker shows the files of the open form first, then all others, and can show one folder.
- Other files in the folder of an entry are data of the website, such as a map that a script draws. Mica keeps them and moves them with the entry, and does not show them.
- An editor moves, renames and replaces files in the Media view. Mica corrects the path in each field, rich text and block in the same change, so a path stays the only identity of a file. It refuses the move when it cannot read all the content that can use the file.
- Mica shows where each file is used, from one scan of the content for all files. It stores no index and no count. When a part of the content cannot be read, Mica never says "Not used".
- Alternative text belongs to the use, not to the file. A new use offers the texts of the other uses.
- When an editor deletes an entry, Mica offers to delete the files that only this entry uses. The offer is off by default.
- A folder is there while it has a file, as in Git. Mica makes no placeholder file for an empty one.
- `mica check` warns about a folder with more than 1,000 files.
- A script in `@micacms/astro` moves the files of an existing site, and a guide for a coding agent describes the steps.

## Consequences

- An entry is not complete in one folder. To move one to another repository, copy its media too.
- After a change of an ID, the folder in `media/` has the name of the old ID.
- A site that has many uploads and no folders gets a long main folder. The search and the pages keep it usable, and an editor can move the files into folders later.
- A file that nothing uses stays until an editor deletes it. The filter "Not used" finds it.
- A move of a file changes each document that uses it. A move of a folder can change many documents in one publish, and a link to the file from another website stops.
- The same bytes under a second name are not possible through Mica. A file that Git LFS did not download is not compared.
- Each commit writes a new tree for each folder in the path of a file. A folder of 5,000 files is a tree of about 310 kB for each change. That is why `mica check` warns, and why a large site needs folders.
- Mica cannot move or delete media while a part of the model is read-only, because a field that it does not know can use the file.
- Change this decision when: sites need rights for each folder, or more files than a Git repository can hold (then a media provider, [48](0048-media-values-and-providers.md)).
