# 60. A bundle of the templates makes preview pages without a dev server

**Status:** Proposed. A trial: [semver](0030-semver-covers-the-public-surface.md) does not cover it.

## Context

The live preview ([37](0037-live-preview.md)) needs `astro dev`: Node, all packages of the website, and a server that nobody made for the internet. A phone cannot run it, and it is much for a small server ([38](0038-self-hosted-live-preview.md)). Editors change the content there, and not the templates.

## Decision

- `appPreviewConfig()` of `@micacms/astro/app-preview` changes the Astro config of a website, so that `astro build` makes no pages. It writes a bundle: the templates as JavaScript, their styles, scripts and fonts, and the few other files that they read. The content is not in it.
- A host runs the bundle with the content and the drafts of now, and makes a page when somebody opens it. The host can be a web view on a phone, or Node. It gives the templates a few functions of `node:fs` and `sharp`, and nothing else of Node.
- `contract.ts` has all that a bundle and a host agree on. The website, the server and the app have different versions of Mica, so the bundle has a format number. A host refuses a format that it does not know, and keeps the last bundle that it can use. Each change of the contract that an older or newer host does not understand raises the number.
- `push.js` puts the bundle at `refs/mica/previews/<branch>` of the repository with the content. This is no branch: a clone does not get it, no pipeline starts, and the history of the content does not change. Each branch has a bundle of its own, for a second Mica on a staging branch.
- The same templates give the same bundle and the same commit, so nobody loads it again.
- A template keeps results in the variables of its module, because a build makes each page one time. So each change of the content needs a renderer that has made no page yet.

## Security

- The bundle is code that runs in a preview. Who can push to the repository with the content can also push to this ref, and the branch protection of a Git host does not cover it. So a host gives the bundle no secret, no write access, and no network except the hosts that the website names. A website without the ref has no such preview.
- The stand-ins for Node's modules are for the compatibility of the hosts, and not a border: in Node, the code can reach the real modules. Node hosts need a container as the border.
- A private variable of the website (`import.meta.env` without `PUBLIC_`) is not set in a bundle, and Astro's key for server islands is not in it.

## Consequences

- A change of a template or of the model needs a new bundle. A change of the content does not.
- Templates that need another package with native code, a search index of a build step, or data from the network do not work. The build runs one page of each route and names what fails.
- Most of what the bundle uses of Astro has no public API: its prerender entry, its static paths, its route cache, and its virtual modules for the content and the images. `scripts/app-preview-test.mjs` compares each page of the example website with the one of its build, so an update of Astro that breaks this fails in CI.
- Each new bundle is a full download, and the old one stays in a clone until Git removes it.
- Change this decision when: Astro gives a public way to render pages outside its build and its server. Or when the trial shows that many websites have templates that do not work.
