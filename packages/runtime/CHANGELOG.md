# Change Log - @micacms/runtime

This log was last generated on Sat, 02 Jan 2027 16:51:36 GMT and should not be manually modified.

## 0.22.0
Sat, 02 Jan 2027 16:51:36 GMT

### Minor changes

- Plugins are removed: Mica does not load packages from a plugin folder, and ignores `MICA_PLUGINS` and `MICA_PLUGIN_DIR`.

### Updates

- The tests remove their temporary folders.

## 0.21.1
Fri, 01 Jan 2027 22:51:35 GMT

### Patches

- Discarding a new entry also removes its empty folder.
- A request for `/favicon.ico` gets Mica's icon.

## 0.21.0
Fri, 01 Jan 2027 08:01:46 GMT

### Updates

- The image build knows the manifest of the browser demo.
- Comments name the page Changes.
- The tests use the name of the new example website.

## 0.20.1
Thu, 31 Dec 2026 16:08:34 GMT

_Version update only_

## 0.20.0
Thu, 31 Dec 2026 15:11:30 GMT

_Version update only_

## 0.19.2
Wed, 30 Dec 2026 23:01:43 GMT

### Patches

- The preview image has no dev server. It makes pages only from the templates that the CI of the website pushes with `mica preview push`, and the editor says when there are none yet. A self-hosted preview without that job shows no page any more: add the job. The volume for `/cache` and the variable `MICA_PREVIEW_SITE_PATH` have no use.

## 0.19.1
Wed, 30 Dec 2026 22:16:49 GMT

_Version update only_

## 0.19.0
Wed, 30 Dec 2026 15:25:51 GMT

### Minor changes

- The self-hosted preview can run without `astro dev`: Mica brings in the bundle that the website's CI pushes with `mica preview push`, and the preview image makes the pages from it. It installs nothing, needs no network and starts in seconds. A website without a bundle keeps its `astro dev`.

### Updates

- The Overview says when the published content changed last

## 0.18.1
Tue, 29 Dec 2026 07:32:03 GMT

### Updates

- `/schema` gives the groups of the menu.

## 0.18.0
Mon, 28 Dec 2026 10:17:12 GMT

### Patches

- Publish refuses the removal of an entry or a file that is still in use, also when another entry of the same collection cannot be read.

### Updates

- The schema answer has the icon of each collection and singleton.
- The names of new entries and files come from the core.

## 0.17.0
Fri, 25 Dec 2026 14:30:05 GMT

### Minor changes

- New: the editor shows a `blocks()` field as cards, with a menu to add a block.
- Breaking: an upload goes into the media library, into a folder that Mica makes for the entry or the month, and the library keeps a file once: the same bytes give the file that is there. A change of an ID or the deletion of an entry leaves the media where they are.
- Experimental: a plugin with the `issues` hook gives advice about a saved entry or settings page. Advice never stops a save or Publish. A plugin that fails or takes more than 10 seconds gives none, with the reason in the log.
- Experimental: the image loads the plugins that the model names from its plugin folder, `/opt/mica/plugins` (`MICA_PLUGIN_DIR`), when `MICA_PLUGINS` permits the package. It checks each one at the start and for each new model: the `./server` entry point, its declaration and its environment variables. A plugin that does not pass is off, with the reason in the log, on the System page and in `check`. Mica does not load native modules.
- New: small previews of images for the editor, with `sharp`. Mica makes them at the upload, and in the background for the images that are there already, and keeps them in a cache folder outside Git: `image-previews` in the data volume. The image uses the WebAssembly build of `sharp`, so it still has no native module. The reference deployment now gives the container 768 MB of memory: change `mem_limit` in your compose file too.
- New: move and rename files of the media library, and replace a file. Mica corrects the paths in all fields and texts that use them. One request gives the uses of all files.
- New: the editor shows a block in a rich text as a card with a form, with a menu to add a block.
- New: Mica checks the values and the links of the blocks in rich text, and a relation in a block follows a new ID.
- A new file goes directly into media/. It goes into the folder of its entry only when the library has a folder for that collection.

### Patches

- Fix: a collection or a singleton with a file type that this version of Mica does not know, in `accept` of a media field, is now read-only in the editor and for agents, as `mica check` reports it.
- Security: newer dependencies. Hono is 4.13.26 or newer, and `@hono/node-server` is version 2.
- A save keeps the values and the files of a block that the model does not permit, and deletes the rich text of a removed block.
- The live preview loads again by itself when the page opens while the website's dev server starts again.

### Updates

- A test of the image previews asks again when a run already goes on.
- Tests and a comment use the `location` kind.
- Tests use the media value object.
- The content service reviews a saved document for the MCP tools.

## 0.16.4
Mon, 07 Dec 2026 09:13:34 GMT

### Minor changes

- The System page of the self-hosted editor shows the free space of the data volume, from one `statfs` call. It no longer reads the size of each file in the clone, which took seconds for a large clone.
- The dashboard counts the media files from directory listings, and no longer reads the size of each file.
- A list item also has the values of the optional columns (`listed: "optional"`), and the schema sends them as `optionalListedFields`.

### Patches

- The list of changes runs `git status` once, not twice: the ignored files come from the same call. On a large repository, this saves about a third of its time.

## 0.16.3
Sun, 06 Dec 2026 15:54:41 GMT

### Patches

- A list of entries sends only the ID, the title, the listed fields, the fields of the page's address and the missing translations, not every value. `?q=` searches every value on the server. A list of 1,482 entries is 241 KB instead of 1.25 MB.

## 0.16.2
Tue, 10 Nov 2026 04:42:58 GMT

### Patches

- Sign-in behind a proxy that ends TLS: the token request repeats the redirect URI of `MICA_PUBLIC_URL`, not the `http://` address of the forwarded request. Before, a provider such as Pocket ID refused the code with `invalid_grant`.

## 0.16.1
Fri, 30 Oct 2026 14:29:32 GMT

### Patches

- The change status names the content files and folders that `.gitignore` hides (`ignored`), because no publication can take them.
- An upload into an entry's media folder while the form is open no longer makes the next save a conflict.
- The self-hosted editor commits as "Mica" in place of "Mica CMS", and its links point to mica.build.

## 0.16.0
Tue, 27 Oct 2026 16:53:31 GMT

### Minor changes

- The self-hosted editor edits localized fields in one language at a time, with a language switcher. Publish refuses a localized ID that another entry has in the same locale. The schema for the editor names prefixDefaultLocale, so that the self-hosted editor's links and preview show the page of the form's language. The dashboard of the self-hosted editor lists the missing translations of each language.

## 0.15.0
Mon, 26 Oct 2026 14:15:44 GMT

### Minor changes

- Breaking: the admin HTTP API names the entry's identity id: routes /collections/:collection/entries/:id, the fields id and idField, ids in the body of a reorder, id in the query of a comparison, and /collections/:collection/id for a new ID.

### Patches

- GET /api/admin/changes/compare with targets compares up to 25 documents in one request, with one status of the pending files, so that a large change set does not run git status for each document. A document that cannot be read fails alone.

## 0.14.0
Sun, 25 Oct 2026 18:05:04 GMT

### Minor changes

- The preview image tells Mica its state and its last 50 lines of output on port 4380 inside the network, without credentials and tokens. The self-hosted editor shows the exact state in its menu, the reason when the preview failed, and the lines on the System page. Without that port, as with an image of one's own, Mica guesses as before.
- The System page of the self-hosted editor lists the last warnings and errors since Mica started, kept in memory only, with email addresses hidden; "Copy report" adds the newest 20 of them.
- The self-hosted Mica can run on demand: before it stops, it tries once more to push a publication that waits, and after a start, the preview image waits up to 30 seconds for Mica's first sync, so that it copies the newest website once.
- The self-hosted editor shows the state of its preview: live while the preview container answers, starting for five minutes without an answer, then stopped, and off without `MICA_PREVIEW_UPSTREAM`.

## 0.13.0
Sat, 24 Oct 2026 13:39:21 GMT

### Minor changes

- The live preview of the self-hosted Mica has an image of its own: ghcr.io/micacms/preview installs and runs the website from Mica's clone, and follows each sync. A self-hoster writes no Dockerfile for it.
- The self-hosted image can show the live preview: the website's astro dev runs in a container of its own on the drafts, and Mica lets only the signed-in editors in, on the name preview.<the editor's name> on Mica's own port. MICA_PREVIEW_UPSTREAM turns it on; MICA_PREVIEW_URL sets another name.

### Patches

- The editor's Content-Security-Policy allows frames from the origins of the live preview, and from no other.

### Updates

- The image and the preview image use the current Node 24 base images.

## 0.12.0
Mon, 19 Oct 2026 07:02:35 GMT

### Minor changes

- A domain rule (`MICA_ADMIT_DOMAINS`) with Google now also needs the account's Workspace domain (the `hd` claim) to be an admitted domain. Google reports a personal account with a company address as verified, so before this, such an account could get in, also after the company removed the person. This tightens admission: a personal Google account needs `MICA_ADMIT_EMAILS`. Put the primary domain of your Workspace in `MICA_ADMIT_DOMAINS`. Editors who sign in with Google through a domain rule must sign in again after the upgrade.
- A full or read-only disk gives a clear message that asks the person who runs Mica to act, and the log names it, instead of "Something went wrong".

### Patches

- The consent page for an agent accepts Allow only one second after it opens, and Mica refuses a sooner one, so that a click hidden behind a pop-up window cannot allow an agent (double-clickjacking). The address check of a client document refuses more IPv6 ranges, and a loopback redirect address must not have a fragment or a user name.

## 0.11.0
Sun, 18 Oct 2026 06:05:29 GMT

### Minor changes

- Support content in a Git submodule of the website repository: when the content repository is on a detached HEAD, the status names the command that checks out the branch, and Publish refuses before it commits.
- The Content-Security-Policy follows the model: only when a coordinates field has a map does it allow the map's hosts for images and connections, and blob: workers. Without a map, it stays same-origin.
- MICA_SITE_URL is the website's address; with a url in the model, the schema gives the editor each page's address.
- Support Git LFS under the content root: Publish sends the LFS files with git lfs push before the push, also from a checkout without the LFS pre-push hook, and the media routes say when a file is an LFS pointer that was not downloaded.
- The preview route gives the address of a dev server that shows the drafts, when the app has one.
- Uploads take GPX, KML, GeoJSON, ZIP and CSV files, each checked from its bytes, and only the types of the field.
- The schema names the reference sets, and a route gives the items of one from its index.
- While a newer content model cannot be read, every write is refused with a 409 that says why, so that a save no longer leaves out the new fields. A content error gets its own status: 409 for a conflict, 422 for an invalid value or a file that cannot be read, 404 for an unknown collection or singleton, and 400 for the rest. The change list names the group of each change. The response types are exported for the editor, the owner policy is required, and the developer policy and MICA_LOCAL_PUBLISH move to the local editor.
- Publish takes a new file along that a link in rich text names, such as a new PDF in the shared folder, and refuses to publish the deletion of a file that rich text links to, or of an entry whose media another entry uses. A save of settings with a malformed body is refused. The list of entries no longer takes ?search=, which nothing used. classifyPath moves to @micacms/core, and exports that nothing used are removed: actorOf, adminAssetsExist, badRequest, checkChangePaths, ContentError, createMediaService, DEFAULT_BASE_URL, DEFAULT_SITE_ID, developerEnvironment, editorOf, FilesError, headRevision, headSource, inRepo, LITERAL, notFound, ReadOnlyError, requestContext, schemaStats and UnknownContentError.

### Updates

- Run the tests without a build first. The OIDC gate and the self-hosted app run their tests the same way, and the image build keeps its dependency install when only a change file is new.

## 0.10.0
Thu, 15 Oct 2026 04:37:22 GMT

### Minor changes

- The self-hosted image can let agents connect at /mcp with MICA_MCP=true. Mica is their OAuth server: a person signs in as for the editor and allows each agent on a consent page, and Mica stores no tokens. MICA_MCP_PUBLISH lets a person also allow an agent to publish.

## 0.9.0
Wed, 14 Oct 2026 11:51:45 GMT

### Minor changes

- /ready has the status degraded (HTTP 200) when something needs a person, and lastSyncAt.
- A Git call can have its own time limit. SyncStatus has no restartRequired any more.
- Saves keep undeclared keys and `.mdoc` files, and a URL change moves every file of the entry. A singleton without a file opens with its defaults.
- `checkSchema` and `readOnlyParts` moved to `@micacms/core` (`readManifest`).
- Self-hosted sign-in: `MICA_SESSION_SECRET` is always required. `MICA_SIGNIN_WINDOW_MS` is now `MICA_SIGNIN_WINDOW_MINUTES`. Plain-HTTP discovery is allowed only for an issuer on this machine.
- `NODE_ENV` is no longer read: plain HTTP and a write without an Origin header are allowed only for an address on this machine. `MICA_PUBLIC_URL` must be an origin without a path. `MICA_ADMIN_ORIGINS` and `MICA_ADMIN_DIR` moved to the local editor. `isProduction` is now `isLoopback`.
- No whole media file in memory: an upload is one file that streams to disk, the file route streams, revisions are cached streamed hashes, and a URL change copies media on disk. ContentFiles has readHead, readStream and receive instead of readBinary, and apply returns what its after callback reads under the lock.
- Read and write every entry and singleton in its own folder. Opening an entry no longer lists its collection.

### Patches

- When Publish waits for commits that no remote has, it names git push -u origin HEAD for a branch without an upstream.
- Discard, Delete and Reorder check the revision that the editor saw, as Publish does: a colleague's later save is a conflict (409), not lost. The comparison returns the revisions of the files it shows.
- Security: the content files refuse a symbolic link out of the content root; a route slug is one folder name; a name such as `constructor` is not a collection (400, not 500); `headSource` paths go through `contentPath`; an upload request carries at most 4 files, prepared one after another; the media route removes only its own prefix.
- The Publish page shows an entry with no "before" while the published version still names repeater rows by number.
- Publish reads unchanged files from the working tree and only the drafts that stay behind from Git: a deletion no longer starts one Git process for each file of the site.

### Updates

- The sign-in code exports its discovery, for the check command of the self-hosted image.
- Import the internals of @micacms/core from @micacms/core/internal.

## 0.8.0
Tue, 13 Oct 2026 19:37:59 GMT

### Minor changes

- Opening an entry, the free-URL check, the dashboard, the System page and the change list read only what they show; the media file route answers 304 with an ETag
- Breaking: ContentFiles has stat(); the media list reads no file and has no dimensions, which /admin/media/info gives for one file; a single entry's response has no position

### Updates

- Comments only
- Uses the rich-text path rules from @micacms/core

## 0.7.0
Tue, 13 Oct 2026 14:06:11 GMT

### Minor changes

- Breaking: findReferences also returns settings pages, as { kind: 'entry' | 'singleton', ... }; a save with updateLinks moves the links to a renamed entry along, and a URL change and those links are published together
- The media usage and delete routes: a file that no field and no rich text uses can be deleted, as a pending change
- An upload from an entry's form goes into that entry's media folder, and a new entry's uploads move with its URL at the first save; videos are refused
- A new content model is used without a restart: the runtime checks the manifest on admin requests and before Publish, and keeps the model in use when the new one cannot be read
- Breaking: Publish commits only the chosen changes, together with the new entries and files they use; Save no longer checks required fields, and Publish does; each publication's commit ends with the trailer 'Published-with: Mica'; the staging status reports unpublished commits as 'unpushed' instead of 'ahead'
- The local editor's Publish refuses while the branch holds other commits that no remote has, so it never sends a developer's own commits

### Patches

- A save with keepMine is logged with the editor's identity
- Publish, Discard and conflict choices are logged with the editor's identity, without content

## 0.6.0
Tue, 13 Oct 2026 11:14:11 GMT

### Minor changes

- `layoutProblems` lists the entries in the other layout; the local editor refuses to start on any, and a list request that meets one answers 409 with the files.
- Publish refuses a change set that would leave a broken relation or a missing media file: a changed document that links to nothing, or a deleted entry or file that another document still uses. The delete warning also finds relations in nested fields.
- Breaking: every Mica configuration variable starts with `MICA_`: `MICA_LOG_LEVEL`, `MICA_CONTENT_ROOT`, `MICA_MAX_UPLOAD_BYTES`, `MICA_TRUST_PROXY`, `MICA_ADMIN_ORIGINS` and `MICA_ADMIN_DIR`. The old names are not read. `MICA_CONTENT_ROOT` has no default any more.
- Breaking: requires Node 24 or newer.
- Internal: removed unused exports (`ulid`, `isUlid`, `intParam`, `validationFailed`, `RateLimiter.reset` and the `invalid_credentials` error code). The README states that the package is internal.
- Breaking: an image field refuses HEIC files, because Astro cannot process them. Convert them to JPEG first.

### Patches

- Publish in the local editor pushes a new branch to `origin` and sets its upstream; without a remote, the message names the command.

### Updates

- Tests for a media value with alt text.

## 0.5.0
Tue, 13 Oct 2026 04:44:02 GMT

### Minor changes

- A field kind from a newer `@micacms/astro` no longer stops Mica: only its collection or singleton becomes read-only, writes and publications of it are refused with the reason, and `/admin/schema` reports it as `readOnly`.
- Edit and publish on a Git working tree in both apps. The content files (`contentFiles`, `ContentFiles` with `apply()`) and the content store move here from `@micacms/connectors`; Publish commits exactly the reviewed paths and refuses a file saved again after the review; an owner policy lets an app keep its own clone in step. The SQLite driver, the draft store and the provider connectors are removed, and `/ready` reports reason codes.

## 0.4.0
Sun, 11 Oct 2026 15:57:57 GMT

### Patches

- Security: keep a client's x-request-id only when it is short and plain, and send text media as UTF-8

### Updates

- Security: refuse an oversized request before reading it: 2 MiB for JSON, and at most 10 files of MAX_UPLOAD_BYTES per upload; the editor uploads in batches
- Security: with TRUST_PROXY, take the client address from the right-most X-Forwarded-For entry, and rate limit the sign-in callback
- Security: refuse every content path that could leave the content root, in every connector and in the media routes; no write or delete can name the root itself
- Add a Content-Security-Policy to every response, and serve the editor font from the admin instead of Google Fonts
- Security: refuse SVG uploads, do not list or serve SVG files, and serve every media file in a sandbox, as a download unless it is an image
- Security: /health checks only the process; the new /ready checks the database and the repository, cached for 30 s; neither shows the repository or the uptime
- Security: over https, prefix the session and CSRF cookies with __Host- and send Strict-Transport-Security; in production, refuse an http:// public URL except on loopback
- Require hono 4.13.7 and image-size 2.0.3, which fix published security advisories
- Correct a comment about sign-in rate limiting

## 0.3.0
Sat, 10 Oct 2026 18:31:39 GMT

### Minor changes

- Remove `sessions` from `OperationalInfo.database`: the self-hosted database no longer holds sessions.

## 0.2.2
Sat, 10 Oct 2026 15:31:13 GMT

_Version update only_

## 0.2.1
Sat, 10 Oct 2026 14:58:49 GMT

### Patches

- Show a URL change on the Publish page as one renamed entry, with only the changed fields.

## 0.2.0
Mon, 31 Aug 2026 06:07:50 GMT

### Minor changes

- The Publish page can show what a pending change does, as a before/after comparison rather than a diff: each changed field is one row with the stored value beside the staged one, worded by the field type — Yes/No for booleans, option labels for selects, file names for media, breadcrumbs into sections. The server gained `GET /api/admin/changes/compare`, which reads the same document from the repository and from the pending workspace — HEAD versus the working tree locally, the repository versus the draft overlay when deployed.
- A larger refactor. Saves now land in a draft workspace and an explicit Publish writes them to the repository as one commit — a working tree under the local connector, a draft store behind the provider connectors. The editor split into composable packages: an authentication-neutral runtime, the admin SPA as built assets, a server-only OIDC gate, and two composition roots — `@micacms/editor` (`npx`, loopback, no authentication code at all) and `@micacms/self-hosted` (Docker, behind OIDC). `MICA_MODE` is gone: the mode is which app you run. `@micacms/model` was renamed to `@micacms/core`.

### Updates

- Migrated the repository tooling from pnpm workspaces to Rush.

