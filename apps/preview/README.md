# @micacms/preview

The image of the live preview of the self-hosted Mica. It makes the website's
pages with the drafts in Mica's clone. Mica's gate forwards the preview's host
name to it. It is not published to npm: it ships only as
`ghcr.io/micacms/preview`, the target `preview` of the repository's
`Dockerfile`.

It waits for Mica's clone in `/mica/repository` (Mica's volume, mounted
read-only), and finds the content root as Mica does. Then it has two ways:

- **From the bundle of the templates**
  ([ADR 61](../../docs/adr/0061-the-hosted-preview-runs-the-bundle.md)), when
  the website pushes one with `mica preview push`: `src/bundle/`.
- **With the website's `astro dev`**
  ([ADR 38](../../docs/adr/0038-self-hosted-live-preview.md)), until the first
  bundle comes: `src/dev-server.ts`.

## From the bundle

1. Mica puts the newest bundle into `/mica/preview/<commit>/` and names it in
   `/mica/preview/current.json`.
2. A thread (`worker.ts`) loads the templates and the content, and makes the
   pages on port 4321.
3. When a file of the content or the bundle changes, a new thread takes over as
   soon as it is ready. An open page asks for changes, and changes only what is
   different.

It installs nothing and needs no network. `image/` has the lock file of `sharp`,
the one package with native code that the server needs. Update it with
`npm install --package-lock-only` in that folder.

## With the website's `astro dev`

1. It waits up to 30 s for Mica's first sync after Mica's start: Mica writes
   `syncedAt` into its `lease.json` on the volume. Thus, when both start
   together, it copies the newest website once.
2. It finds the website: the nearest folder with an `astro.config.*` above the
   content root.
3. It copies the repository into `/work`, without `.git` and the content root,
   and links the clone's content root in its place, so that each draft is there
   at once.
4. It installs with the lock file at or above the website: `npm ci`,
   `pnpm install --frozen-lockfile` or `yarn install`. The caches are in `/cache`.
5. It starts `astro dev` on port 4321, with `MICA_PREVIEW=1` and
   `MICA_PREVIEW_EDITOR` from `MICA_PUBLIC_URL`.
6. Every five seconds it reads the clone's commit. When a sync or a publication
   changes it, it copies again. It installs again only when the lock file
   changed, and starts the dev server again only when a file changed.
7. After a failure, such as an install while the registry is away, it tries
   again after 30 s, then after longer waits up to ten minutes, or at once at
   the next change of the website.

It removes only the files that it copied itself, so files that an install
generates outside `node_modules` stay.

## State

It reports its state and its last 50 lines of output on port 4380 inside the
network: `GET /status` answers `waiting`, `copying`, `installing`, `starting`,
`running` or `failed`, with a reason and the lines, without credentials and
tokens. The self-hosted Mica reads it for the state in the editor's menu and the
System page (ADR 40). Do not publish the port.

Mica's volume must be read-only: the image refuses to start when it can write it.

## Variables

| Variable | Effect |
| --- | --- |
| `MICA_PUBLIC_URL` | The editor's address. The page script answers only that editor. |
| `MICA_CONTENT_PATH` | The content root, when the repository has more than one. As for Mica. |
| `MICA_PREVIEW_SITE_PATH` | Only for `astro dev`: the website's folder in the repository, when no `astro.config` is above the content root. |

The other variables of the container reach the dev server, for a website that
reads its own. The templates of a bundle do not get them.

## Limits of `astro dev`

- Node 24. npm, pnpm and Yarn through corepack; not Bun, and not Yarn's
  Plug'n'Play (`nodeLinker: node-modules` works).
- It needs the npm registry. The first start installs for some minutes.
- No `git` and no compiler: a package from a Git URL, or one that builds native
  code from source, does not install.
- The clone has symbolic links as plain files, and Git LFS files outside the
  content root as pointer files.
- With the content in a Git submodule, Mica's clone has no website.

What the templates of a bundle cannot use is on mica.build, in the self-hosting
guide.
