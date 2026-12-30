# 63. The self-hosted preview has no dev server

**Status:** Accepted. Replaces the part of [38](0038-self-hosted-live-preview.md) and [61](0061-the-hosted-preview-runs-the-bundle.md) that runs `astro dev` in Mica's preview image.

## Context

The preview container makes the pages from the bundle that the website's CI pushes ([61](0061-the-hosted-preview-runs-the-bundle.md)). A dev server is made for a developer's computer: it runs the code that a request asks for, and a fault in it can give a stranger the container. As a way out for a website without a bundle, it would start by itself, also when somebody deletes the bundle by mistake, and nobody would see it. It also needs the npm registry, the package managers in the image, a writable disk and a cache, and it makes each change of the preview a change of two systems.

## Decision

- Mica's preview image makes pages only from a bundle. It has no dev server, no package manager, no working copy of the website and no cache.
- Without a bundle, the image waits. Once Mica's first sync has ended, it says that there are no templates, and what brings them. The editor's menu shows "Preview stopped" with this reason. When the sync itself failed, the problem is on the System page ([40](0040-recent-problems-on-the-system-page.md)). The container takes the first bundle by itself, and an editor that is open sees the preview when its window gets the focus again.
- The health check of the image says whether its server answers, not whether there are templates: a restart brings none.
- An image of one's own can still run a dev server behind the gate. An operator chooses it on purpose, and keeps it up to date.
- The local editor keeps `astro dev`: there, a person changes the templates too, and the server answers only that computer.

## Consequences

- The preview needs the CI job with `mica preview push`, and Astro 7.4 or newer. A new setup shows no page before the first push.
- The container can have a read-only file system and a network that leads only to Mica.
- A website whose templates cannot work from a bundle ([60](0060-preview-pages-from-a-bundle.md)) has no preview in the self-hosted Mica, or an image of its own.
- When somebody deletes the bundle, the preview keeps the templates that it runs until its next start.
- Change this decision when: many websites cannot make a bundle and need a preview on a server.
