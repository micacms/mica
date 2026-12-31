# @micacms/preview

The image of the live preview of the self-hosted Mica. It makes the website's
pages with the drafts in Mica's clone. Mica's gate forwards the preview's host
name to it. It is not published to npm: it ships only as
`ghcr.io/micacms/preview`, the target `preview` of the repository's
`Dockerfile`.

It makes the pages from the bundle of the templates that the website's CI pushes
with `mica preview push`
([ADR 61](../../docs/adr/0061-the-hosted-preview-runs-the-bundle.md)). It has no
dev server ([ADR 63](../../docs/adr/0063-the-hosted-preview-has-no-dev-server.md)).

## How it works

1. It waits for Mica's clone in `/mica/repository` (Mica's volume, mounted
   read-only), and finds the content root as Mica does.
2. Mica puts the newest bundle into `/mica/preview/<commit>/` and names it in
   `/mica/preview/current.json`.
3. A thread (`src/bundle/worker.ts`) loads the templates and the content, and
   makes the pages on port 4321.
4. When a file of the content or the bundle changes, a new thread takes over as
   soon as it is ready. An open page asks for changes, and changes only what is
   different.

It installs nothing and needs no network. `image/` has the lock file of `sharp`,
the one package with native code that the server needs. Update it with
`npm install --package-lock-only` in that folder.

## State

It reports its state and its last 50 lines of output on port 4380 inside the
network: `GET /status` answers `waiting`, `starting`, `running` or `failed`, with
a reason and the lines, without credentials and tokens. The self-hosted Mica
reads it for the state in the editor's menu and the System page (ADR 40). Do not
publish the port.

Without a bundle, it is `waiting` until Mica's first sync ended, then `failed`,
with what to do as the reason. It takes the first bundle by itself. The health
check of the image says only whether the server answers, not whether it has
templates.

Mica's volume must be read-only: the image refuses to start when it can write it.

## Variables

| Variable | Effect |
| --- | --- |
| `MICA_PUBLIC_URL` | The editor's address. The page script answers only that editor. |
| `MICA_CONTENT_PATH` | The content root, when the repository has more than one. As for Mica. |

The templates do not get the other variables of the container. What they cannot
use is on mica.build, in the guide [Preview on a server](https://mica.build/docs/preview-server/).
