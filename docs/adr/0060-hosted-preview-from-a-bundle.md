# 60. The hosted preview can use a bundle in place of a dev server

**Status:** Proposed. A trial for one website; the default stays [38](0038-self-hosted-live-preview.md).

## Context

The preview of the self-hosted Mica runs `astro dev` in a container ([38](0038-self-hosted-live-preview.md)). A development server is much for this task: it installs all packages of the website, needs the npm registry, takes one to three gigabytes of memory with a large website, and serves code that nobody made for the internet. On a server, editors change the content and not the templates. The iPhone app already makes pages from a bundle: the templates as JavaScript, without the content, from `astro build` with `appPreviewConfig()`.

## Decision

- `app-preview/serve.ts` of `@micacms/astro` is a small HTTP server that makes the pages from this bundle and the drafts in Mica's clone. Its container needs Node, this folder and `sharp`. It mounts the bundle and Mica's volume read-only, has a read-only file system, and gets none of Mica's secrets.
- The website's CI builds the bundle when a template changes, and sends it to the server. A save or a publication needs no new bundle.
- The gate, the sign-in, the address and the variables of [38](0038-self-hosted-live-preview.md) stay the same: the server answers on the same port, and gives its state on the same status port.
- The templates run in a thread. They keep the content in memory, so each change of the content starts a new thread. It takes over when it is ready, and the old one ends after its last page. When the new one does not start, the old one stays.
- A page that somebody opens comes before an update. While somebody looks at pages, the next thread waits with the content, and takes only the texts that changed. After a start, the server makes the home page and the lists in advance. It keeps the pictures in memory for the next threads.
- Updates are calm: the first change shows at once, and then there is at most one update in three seconds, with all changes until then.
- An open page asks for the next version and waits for the answer. Then it changes only the elements that are different, with the code of the app. It loads again when that is not possible, such as after a change of a script's data. There is no WebSocket.
- A page can load only from its own address and from the hosts that the website names in `appPreviewConfig()`.
- The local editor keeps `astro dev`: there, a person changes the templates too.

## Consequences

- The next thread needs memory for a second copy of the content. With a large website, the container needs about 800 MB.
- A change of a template shows after CI has built the bundle, and not after Mica's next sync.
- An entry with an error is left out until it is valid, as in the local preview. Its own page keeps its last state while it is open.
- Vite's tools are not there: no development toolbar, and no pages that exist only in `astro dev`.
- What the bundle cannot do is missing here too: templates that need a native package other than `sharp`, a search index that a build step makes, and redirects.
- The bundle and the server must come from the same version of `@micacms/astro`. The bundle has a format number, and the server refuses another one. It says in its status when the content model is not the one of the bundle.
- Change this decision when: the trial shows that the bundle works for most websites. Then Mica's preview image can use it, and [38](0038-self-hosted-live-preview.md) changes. Or when it fails for common templates: then `astro dev` stays the only way.
