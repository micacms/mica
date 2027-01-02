# Preview of a page in the app

The app shows a page of the website with the drafts on the phone, with no server, no Node and no network. The templates of the website run on the phone, in WebKit. The self-hosted preview runs the same bundle. Decision record 60 has the bundle and its limits, and issue #468 has the start of the idea.

## How it works

| Step | Where | What |
| --- | --- | --- |
| 1 | CI or a computer | `mica preview build` makes a bundle and no pages: the templates as JavaScript, the styles, scripts and fonts, and the few other files that the templates read. The content is not in it. The website needs only `micaPreview()` in its `astro.config`. |
| 2 | CI or a computer | `mica preview push` does the same, and puts the bundle at `refs/mica/previews/<branch>` of the repository with the content. The same bundle is not pushed again. It is one commit without a past, and no branch: a clone does not get it. |
| 3 | The phone | The app gets this ref with the access that it has already, and reads the files from the Git objects. |
| 4 | The phone | A web view that nobody sees, without a network, takes the content with the drafts and runs the templates. |
| 5 | The phone | A second web view shows the page. The app answers each of its requests: pages, styles, images. Only the `hosts` of the bundle are open. |

An entry can have no page of its own, when the template leaves it out. Then the app shows the nearest page above its address, goes to the entry there, and says so.

A tap on a text opens its field. The marks are the ones of the live preview (`packages/astro/src/preview`). After a change, the app makes the page again and changes only the parts of the shown page that are different (`update.ts`). The page stays at its place. When a script of the page would need the change too, the page loads again behind a picture of itself, and goes back to its place.

Code can import a JSON file of the content directly, such as the words of the interface. The bundle leaves these imports open, and the app answers them with the content on the phone (`imported.ts`). So these texts have marks and drafts too.

The demo of the app has a website of its own in `Demo/src`. Its bundle is in the app (`Demo/preview`), so the demo shows a preview with no host. `scripts/demo-preview.sh` makes it again.

- `packages/astro/src/app-preview`: the integration, the start of the renderer (`entry.ts`), and what stands in for `node:fs`, `node:path`, `node:crypto` and `sharp`. `apps/local-editor/src/preview-bundle.ts`: the commands.
- `Sources/MicaGit/Site+Preview.swift`: the ref. `Sources/MicaContent/Preview.swift`: the bundle and the content for it. `PreviewPicture.swift`: an image in the size that the page asks for.
- `Sources/MicaPreview/PreviewEngine.swift`: the renderer. `PreviewServer.swift` beside it: the answers. `App/PreviewScreen.swift`: the page with its fields.
- `Sources/previewcheck`: runs the renderer and a page with the website of the demo in the WebKit of a Mac. `scripts/check.sh` starts it.

## When something fails

- iOS can end a web view that needs much memory. The app starts another renderer for the next page.
- When a change cannot be made, the last pages stay, a sign says it, and the next change tries again.
- When the bundle on the phone does not start, the app asks the host for another one.
- An entry that the templates do not take, such as after a change of the model, is left out.
- A template that gives no answer for 30 seconds ends, and the page says so. The time while the app sleeps does not count. The other pages get a new renderer.
- The host names all its refs with each answer. So the app knows without another question that a website has no bundle, and the forms then have no preview button. The button of the website stays: it says what is missing and has a link to the guide.
- The download of a bundle has a connection of its own, so Publish does not wait for it. It ends when the person closes the preview.
- The renderer has no network and cannot leave its page. WebRTC is closed in both web views. This stops a mistake, and not somebody who wants to get the content out: a frame with `srcdoc` still has WebRTC, and the bundle itself names the hosts that a page on the screen can use. So the templates need the same trust as the code of the website. Who can push to the repository can change them (decision record 60).
- Only hosts such as `https://tiles.example.com` and `https://*.example.com` count. The app ignores `*` and a scheme alone.
- A link to another website opens after a tap. When no finger was on the page in the last second, such as with VoiceOver or from a script, the app shows the address and asks.

## Results

Measured on 29 December 2026 with two websites: the example website of this repository (101 pages, three languages), and a real one with about 2000 pages and photos in Git LFS. The times are from the release version in a simulator on a Mac. The menu of the preview shows the times.

| | Example website | Large website |
| --- | --- | --- |
| Pages equal to the ones of a normal build | all 97 | all but one |
| Routes that work | 10 of 10 | 36 of 37 |
| Build of the bundle | 1 s | 18 s |
| Bundle to download | 0.8 MB | 6.4 MB |
| Start of the preview | 1.2 s | 2.8 s |
| One page | 20 ms | 1.2 s, and the same after a change |
| Memory of each renderer | 60 MB | 250 MB |

On an iPhone, the large website starts in 5.5 s. A page of a tour takes 0.35 s, and 1 s after a change. The slowest pages, with a waypoint, take 1 s, and 2.8 s after a change. The pages are as fast as in the simulator, the start takes twice as long.

The one other page differs only in the name of a picture: the name has a hash of a smaller image, which the app makes with another tool. The route that does not work makes share images with `sharp`, which nobody needs in a preview.

## What we learned

**The concept**

1. The templates need no change. Vue islands, a map, an elevation profile and translated pages work.
2. The bundle needs a new build only when the templates or the model change. A publish changes the content, and the app has the content.
3. The time of a page is the time of its templates. The large website looks at all its entries for each page, and this is almost the whole time. Astro itself needs a few milliseconds.
4. Templates keep results in variables of their module, because a build makes each page one time. So each change needs a renderer that has made no page yet. The app keeps one ready, which makes a change fast and doubles the memory.
5. Synchronous requests from the web view to the app are slow in large numbers. The renderer therefore knows all paths and answers "does this file exist" itself.

**The content**

6. Images in Git LFS are often not on the phone. The page shows an empty area until the photo is there. The app loads up to 12 files that a template reads itself. Git LFS has only the full size of a photo, so with mobile data or in Low Data Mode a page gets 5 MB of photos, and a button loads the others and says how much they are. Templates that calculate from a photo or a track show another page until the file is there.
7. A draft with an error, such as a text that is too long, does not show on the page: the file on the phone keeps the last correct text.
8. The marks change texts a little. A template that measures a text, cuts it, or asks whether an image has a description gets another answer. The live preview of the editor has the same limit. An address with an encoded mark in it broke links: the renderer removes such marks.
9. A tap finds texts and images of the content, also the ones that code imports as JSON. It finds a date, a number or an option from the texts beside it (decision record 62). It does not find a value whose field is not clear.

**The bundle**

10. A ref that is no branch is the right place: nobody gets the bundle who does not ask for it. GitLab and GitHub both accept it, start no pipeline for it, and give it to a deploy key and to a person who signed in. Each new bundle is a full download, because it has no past, and the old one stays in the clone. The app needs a way to remove it.
11. An icon library as whole package was 85 % of the files of the large bundle. The bundle must have only what the templates use.
12. A new host, such as the one of a map, must be in the list of the bundle. A forgotten one is missing in the preview only.
13. A key for a map or another service that is limited to the address of the website probably does not work, because the preview has another address. Nobody tested this yet.

**The interface**

14. A sheet of iOS covers the page as soon as the keyboard comes. A bar above the keyboard keeps the page visible, and is right for plain texts. Formatted text and lists need the sheet.
15. The frames are a layer of their own above the page, and above its dialogs. An outline on the element was cut off in rows that scroll and at the edge of the screen. The frame needs a light line around it for dark pages.
16. A page of a large website takes seconds on a phone. The app shows the steps to the first page, and later a small sign on the page with what it does now. Work that nobody asked for has no sign, such as the second pass of a page when a file for a template came from the host.

**The tests**

17. A simulator is not a phone. On a phone, the folder of the app has two paths, `/var/…` and `/private/var/…`. The first version for a phone therefore gave the templates all content with wrong paths, and each page was "not found". A check now reads the content from such a folder.
18. Astro answers an error of a template with an empty page. The renderer passes the error on, so that the page says what the template needs.

19. A page that changes its content without a load, such as with the `ClientRouter` of Astro, loses the marks. In the preview, each link loads its page.

## What a website must do

- Read files only with `readFileSync`, `existsSync` and `readdirSync`, and write none.
- Use no package with native code except `sharp`, and of `sharp` only the change of a size and a format.
- Get no data from the network during the build. The renderer has no network.

The build of the bundle runs one page of each route with these limits and prints the routes that do not work.

## Open questions

- Does Apple accept it? The app runs JavaScript that comes from the project of the person, inside WebKit, and it shows only the website of that person. Guideline 2.5.2 allows no code that changes what the app does. Only a review can answer this.
- Does iOS stop a renderer with 250 MB after a long time or on an older phone?
