# @micacms/demo

Mica to try in a browser, with the example website (`examples/portfolio`). It is
a folder of static files: there is no server, no account and no database. What a
person changes stays in the tab, and is gone when the tab closes.

It is a demo, not an edition of Mica: it has one website, and publishing writes
no commit. It is not published to npm.

## How it works

The editor, the runtime and the example website are the real ones, without a
change for the demo.

1. The page `/` starts the runtime in the tab (`src/server.ts`), and shows the
   editor in a frame.
2. A service worker (`src/service-worker.ts`) hands the requests of the editor
   and of the website's pages to that tab. Static files go to the network.
3. The content is in memory (`src/memory.ts`), and `src/git.ts` answers the Git
   commands of the runtime from it. Photos load when they are shown.
4. The website's pages are at `/site/`. They come from the bundle of the
   templates that `mica preview build` makes. A worker (`src/renderer.ts`) loads
   the bundle again after each change, as the live preview does.

`src/node/` has small stand-ins for the parts of Node that the runtime imports.
A new import from Node in `packages/runtime` can need one here: the build fails,
or the demo does not start.

Only the newest tab runs the demo. A browser without service workers, such as a
private window of Firefox, shows a message.

## Run it

```sh
rush build --to @micacms/demo
cd apps/demo && rushx preview
```

The files are in `dist`. They must be at the root of a host name of their own,
over HTTPS or on `localhost`: the service worker and the website's pages use
addresses from the root.

## Put it online

`vercel.json` has the settings for a Vercel project of its own, with `apps/demo`
as its root directory. An address that only the service worker knows, such as
`/site/journal/`, leads a new visitor to `/`.
