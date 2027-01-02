# 60. A bundle of the templates makes preview pages without a dev server

**Status:** Accepted

## Context

The live preview ([37](0037-live-preview.md)) needs `astro dev`: Node, all packages of the website, and a server that nobody made for the internet. A phone cannot run it, and it is much for a small server ([38](0038-self-hosted-live-preview.md)). Editors change the content there, and not the templates.

## Decision

- `mica preview build` runs the `astro build` of the website with a changed config, so that it makes no pages. It writes a bundle: the templates as JavaScript, their styles, scripts and fonts, and the few other files that they read. The content is not in it. A page that does not work stops the command, as it stops `astro build`: a person can allow it. The website has no second config and no script for it: `micaPreview()` in its Astro config takes the few options that the bundle needs, such as the hosts of a map.
- A host runs the bundle with the content and the drafts of now, and makes a page when somebody opens it. The host can be a web view on a phone, or Node. It gives the templates the functions of `node:fs` that read, and `sharp`. On Node, they also have the modules that only compute, such as `node:buffer`.
- `contract.ts` has all that a bundle and a host agree on. The website, the server and the app have different versions of Mica, so the bundle has a format number. A host refuses a format that it does not know, and keeps the last bundle that it can use. Each change of the contract that an older or newer host does not understand raises the number.
- `mica preview push`, in the CI of the website, builds the bundle and puts it at `refs/mica/previews/<branch>` of the repository with the content. This is no branch: a clone does not get it, no pipeline starts, and the history of the content does not change. Each branch has a bundle of its own, for a second Mica on a staging branch. Git has no time limit, so Mica stops a push without an answer after 2 minutes, looks if the bundle arrived, and tries once more.
- The same templates give the same bundle and the same commit on each computer, so nobody loads it again. The folder of the checkout is not in it.
- A template keeps results in the variables of its module, because a build makes each page one time. So each change of the content needs a renderer that has made no page yet.

## Security

- The bundle is code that runs in a preview. Who can push to the repository with the content can also push to this ref, and the branch protection of a Git host does not cover it. So a host gives the bundle no secret, no write access, and no network except the hosts that the website names. A website without the ref has no such preview. A web view has no network. In a container, the network is the one that its operator gives it, and a template can use it.
- The stand-ins for Node's modules are for the compatibility of the hosts, and not a border: in Node, the code can reach the real modules. Node hosts need a container as the border.
- A file that a template reads can hold a secret, such as `.env`. The bundle has no file that Git ignores: the template does not find it, and the build says so. The build tries the pages without the variables of the CI, because a host does not have them.
- A private variable of the website (`import.meta.env` without `PUBLIC_`) is not set in a bundle, and Astro's key for server islands is not in it.

## Consequences

- A change of a template or of the model needs a new bundle. A change of the content does not.
- The website's server adapter does not run. A page that a server makes for each request, and a server island, are made as every other page. A redirect is a page that leads on, as in a static build. There is no `POST`, no session and no query.
- Templates that need another package with native code, a search index of a build step, or data from the network do not work. The build runs one page of each route, or all of them when the first one reads a file, and names what fails. It cannot try a route on demand, because it does not know its addresses.
- Most of what the bundle uses of Astro has no public API: its prerender entry, its static paths, its route cache, and its virtual modules for the content and the images. `scripts/app-preview-test.mjs` compares each page of the example website with the one of its build, and `scripts/pack-test.mjs` does the same for the usual features of Astro (`tests/preview-bundle`), with the oldest version that works, 7.4, and the newest one. So an update of Astro that breaks this fails in CI, and the preview keeps the last bundle.
- Each new bundle is a full download, and the old one stays in a clone until Git removes it.
- Change this decision when: Astro gives a public way to render pages outside its build and its server. Or when many websites have templates that do not work.
