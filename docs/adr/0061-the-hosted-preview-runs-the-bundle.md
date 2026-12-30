# 61. The self-hosted preview runs the bundle, and needs no dev server

**Status:** Accepted. Extends [38](0038-self-hosted-live-preview.md). What it says about a website without a bundle is replaced by [63](0063-the-hosted-preview-has-no-dev-server.md).

## Context

The preview container runs `astro dev` ([38](0038-self-hosted-live-preview.md)). For a server, that is much: it installs all packages of the website for some minutes, needs the npm registry, takes one to three gigabytes of memory with a large website, and puts a development server behind a public address. On a server, editors change the content and not the templates. The bundle ([60](0060-preview-pages-from-a-bundle.md)) has the templates only, and makes a page from the drafts of now.

## Decision

- Mica fetches the bundle of its branch after each timed sync and unpacks it onto its volume, in a folder with the commit of the bundle as its name. A small file names the newest one, and Mica writes it last. The folder before stays for pages that are open, and the one that the container says it runs. Mica runs no file of the bundle, and a failure stops no sync and no publication.
- The preview image makes the pages from the bundle when there is one. A website without a bundle keeps its `astro dev`. When the first bundle comes, or the bundle is gone, the image changes over by itself. The operator sets nothing: the gate, the address, the variables, the mount and the status port of [38](0038-self-hosted-live-preview.md) are the same for both.
- The templates run in a thread. They keep the content in memory, so each change of the content starts a new thread. It takes over when it is ready, and the old one ends after its last page. When the new one does not start, the old one stays, and the server tries again a little later. When it is a new bundle that does not start, the drafts go on with the bundle before, also after a restart of the container. A thread that does not answer for 30 seconds ends, because a template can wait forever.
- A page that somebody opens comes before an update. While somebody looks at pages, the next thread waits with the content, and takes only the texts that changed. New templates make the home page and the lists in advance. The pictures stay in memory for the next threads.
- Updates are calm: the first change shows at once, and then there is at most one update in three seconds, with all changes until then.
- An open page asks for the next version and waits for the answer. Then it changes only the elements that are different. It loads again when that is not possible, such as after a change of a script's data or of the templates. There is no WebSocket.
- A page can load only from its own address and from the hosts that the website names in `micaPreview({ hosts })`.
- The image has `sharp` with its native code, for the pictures of the pages. It is the only package that the server needs, and its lock file is in `apps/preview/image`, because the lock file of the repository installs native code only for the machine that builds the image.
- The local editor keeps `astro dev`: there, a person changes the templates too.

## Consequences

- With a bundle, the container installs nothing, needs no network and starts in seconds. The content can be in a repository of its own, or in a Git submodule: the bundle comes with it, and the website's code does not need to be in Mica's clone.
- The next thread needs memory for a second copy of the content. With a website of some thousand entries, the container needs about 800 MB.
- A change of a template shows after the CI has pushed the bundle and Mica has synced, not after the sync alone. Between a change of the content model and its bundle, the preview runs the old templates, and says so on the System page.
- An entry with an error is left out until it is valid, as in the local preview. Its own page keeps its last state while it is open.
- What a bundle cannot do ([60](0060-preview-pages-from-a-bundle.md)) is missing here too. Such a website pushes no bundle and keeps `astro dev`.
- The image reads one format of the bundle. For another one, it keeps the last templates that ran and says which side to update.
- The image carries two ways to make a page. Change this decision when nearly all websites push a bundle: then `astro dev` can go from the image.
