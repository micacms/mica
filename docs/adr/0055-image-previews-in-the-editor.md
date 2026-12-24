# 55. The editor shows small previews, prepared before an editor needs them

**Status:** Accepted. Replaces the previews in [18](0018-media-files.md).

## Context

A page of the media library shows 60 images. With the files themselves, 60 photos of 5 MB are 300 MB for one page. Most photos come from a camera or a phone, so this is the normal case. A preview takes about 0.1 seconds for each photo on a small server, so a page without prepared previews takes 6 seconds. Photos arrive in two ways: an upload, and Git (a migration, a developer, a new clone).

## Decision

- The file route gives a smaller WebP with `?preview=small` (480 × 360 pixels or more, for a tile) or `?preview=large` (1,200 pixels, for a text). Only the editor uses it. The website has the images that Astro makes.
- Mica makes the small preview at the upload. The upload does not wait for it.
- For all other files, Mica makes the missing small previews in the background: at the start, and when an editor opens the library. It makes one at a time, so a browser waits for one photo at most. A preview that is not ready, and each large one, is made when a browser asks for it.
- The previews are files in a cache folder outside the content: `image-previews` in the data volume of the image, and `node_modules/.cache/mica` of the project in the local editor. They are never in Git, where they would double the number of files. The name of a preview comes from the path, the size and the time of its file, so a changed file gets a new one. The background work deletes the previews of files that are gone.
- Mica writes an empty file before it decodes an image, and the preview replaces it. An image that cannot be decoded, or that stops the process, thus gets no second try, also after a restart.
- To delete the folder loses nothing. When Mica cannot write to it, it makes each preview on demand.
- The library is `sharp`, which Astro uses too. The local editor takes the native build of the computer. The image takes the WebAssembly build: it is the same on each platform, so the image still has no native module ([31](0031-support-policy.md)), and a damaged or hostile file is decoded in a sandbox. `.pnpmfile.cjs` and `deploy.json` in `common/config/rush/` arrange this, and the image build checks it.
- The editor gets the file itself when it is smaller than 64 kB, when it cannot be decoded, when `sharp` does not run on the platform, when it moves and is in a text, or when it needs too much memory: a file of more than 40 MB, or more than 100 megapixels for a JPEG, 13 for an AVIF or 16-bit image, and 30 for a progressive JPEG and the other types.

## Consequences

- The first start with a large library works for some minutes: about 9 for 5,000 photos on a small server. After that, a start only looks for new files.
- A small preview has about 10 to 40 kB, so 5,000 photos need up to 200 MB on the volume. A backup does not need the folder.
- A move of a file, and a new clone, make its preview again.
- `sharp` adds about 17 MB to an installation of the local editor and 9 MB to the image.
- A preview of a usual photo needs about 100 MB of memory, and the largest permitted image about 350 MB. The WebAssembly build does not give memory back: after many large images of all types, it keeps about 500 MB. The reference deployment has a limit of 768 MB.
- Change this decision when: a library is so large that the background work takes hours.
