# Mica on the iPhone

This app is in public beta. It has a version of its own, and is not a part of Mica 1.0 ([ADR 65](../../docs/adr/0065-the-iphone-app-is-in-public-beta.md)).

Question: can a person who knows nothing about Git change a small website from an iPhone, with no server and no sign-in that ends?

The app holds a lean clone of the website's repository. It reads the content model from `.mica/schema.json` and draws a native form for each collection and singleton, as the Mica editor does. Nothing in the app is made for one website. A phone can have several websites, on gitlab.com and github.com. Each has its own folder, and all stay open, so that a change that waits goes out too. The app opens a project with a deploy key of its own, or as a person who signed in to GitHub.

## Parts

- `Sources/MicaGit`: Git on `libgit2`. A clone of the newest state only, drafts as files that are not committed, commit without a network, and publish on top of what others published. The ref `refs/mica/common` has the last state that the phone and the host had in common. With it, the app knows which commits are its own, also after somebody replaced or took back commits on the host. A host that does not answer counts as no network: the app waits 15 seconds for the connection and 60 seconds for an answer.
- `Sources/MicaGit/Address.swift`: the Git hosts that the app knows, with their SSH fingerprints, and the address of a project as a person copies it from the browser.
- `App/AppModel.swift`, `App/SetupView.swift`, `App/Access.swift`, `App/KeyStore.swift`: the websites of the phone, the connection of a new one, and the keys in the Keychain. The app can read a key after the first unlock of the phone, because it also sends changes in the background. The person can bring the key to the host in four steps, or send a message with all of it to somebody else. The app tries again each time it comes back to the screen. Before the app loads a new website, it asks the host whether the key can write. When a sync brings another content model, the app opens the website again, because the old forms do not know each field.
- `Sources/MicaGit/GitHub.swift`, `App/Account.swift`: the sign-in with GitHub. A person signs in on the page of GitHub, chooses there which projects Mica can open, and then taps one of them in the app. The app is registered as a GitHub App with the permission to read and write the content of a project, and with no other one. The access is in the Keychain. The address of the clone says whether a website has a key or the sign-in: `Site.isWeb`. A commit of a person who signed in has the private address that GitHub gives each account (`ID+name@users.noreply.github.com`), so that GitHub and the host of the website know the author. When GitHub does not take the access any more, the changes stay on the phone and the app asks for a new sign-in. See [The registration at GitHub](#the-registration-at-github).
- `App/Connector.swift`: one try to bring a website to the phone, for both ways.
- `Sources/MicaContent/FoundSite.swift`: a project can have several websites, each one in its own folder. The app then asks which one a person wants, and keeps the answer in `.git/mica-root` of the clone. One website of a project can be on the phone at a time.
- `App/WelcomeView.swift`: the first screen, with a demo. The demo is the website of `Demo`, which is in the app: the personal website of an illustrator who does not exist, with each kind of field, blocks, and texts in two languages. Its labels are in the language of the app (`Demo/schema.de.json`). `Fixture` is a smaller website for the checks. It has a Git host of its own in its folder (`Site.create`), so each step is the same as for a real website, and nothing leaves the phone.
- A photo or a file can come into the library before anything uses it. It is a draft of its own. `.git/mica-added` has its path, because the app puts other new files away when no document uses them.
- `App/PublishView.swift`, `App/DraftPage.swift`, `App/ClashView.swift`: what is not on the website yet, and what stops Publish. When two people changed the same entry, a person sees both versions and chooses one for each entry. An answer counts only for the state of the host that the person saw: `Decisions` in `Sources/MicaGit/SiteTypes.swift`.
- `Sources/MicaContent/Workspace+Live.swift`: whether the website shows the last change. A build of the website has a `mica.json` with the commit of its content (`docs/adr/0059-a-build-names-the-commit-of-its-content.md`), and the app reads it after Publish. It needs the address of the website, and a website whose Mica writes the file. When the website does not show the change after 20 minutes, a person can publish it again (`publishAgain`). On the status page, this is possible at once. The app then pushes a commit without a change, and the host builds the website again.
- `App/WorkPanel.swift`, `Sources/MicaContent/Work.swift`: how far a clone, a publish or a fetch is, with the bytes that Git and Git LFS transfer. It shows on each page after a short moment, because the forms wait for the end of a publish. When nothing moves for 10 seconds, it says so. A button whose action runs keeps its colour and says what it does (`Working`).
- `App/Messages.swift`: a message of the phone itself when a publish ended while the app was not on the screen. A person can switch it on when a change waits for the network. No server is involved.
- `App/Background.swift`: finishes a publish when the app leaves the screen, and asks iOS for a start when a change still waits. iOS decides when that is.
- `Sources/MicaGit/SecureShell.swift`, `Sources/MicaGit/Connection.swift`: the connection to the Git host, with [SwiftNIO SSH](https://github.com/apple/swift-nio-ssh) of Apple. It uses the encryption of iOS, so the app contains no encryption of its own. The app accepts only the known fingerprints of the host. Some networks close the port of SSH: when it does not answer, the app uses the other address of the host on port 443, with the same fingerprints (`Sources/MicaGit/Door.swift`).
- `Sources/MicaGit/WebCommand.swift`: the same connection over HTTPS, for a person who signed in. It is one request for each question of Git, with `URLSession`. The access goes only to the host of the project, also when that host sends the app to another address.
- `Sources/MicaGit/LargeFiles.swift`: the images and the other files of a website that uses Git LFS. The project folder has only the pointers, and the files are in `.git/lfs`. An image comes to the phone when it is on the screen, or almost, and another file when somebody opens it. Both stay there. Before a push, the app sends the new files. When one does not arrive, nothing is pushed. With a deploy key, the access comes from `git-lfs-authenticate` over SSH, for a short time. A person who signed in uses the same access as for Git. `.gitattributes` decides which files are in Git LFS, and the app never changes it. The app ignores `.lfsconfig`, so the repository cannot send the access to another server.
- `Bridge`: turns the model and an entry into a form, and the form into files, with `@micacms/core`. It decides everything about the model. `bridge.ts` has the calls that Swift can make, and each other file has one topic. What the Mica editor also needs is in the core, such as where a file is used, what changed between two versions, and what Publish refuses. The check of a new file is the one of the Mica server (`packages/runtime/src/lib/file-type.ts`). `Bridge/language.ts` has the language of the app, for the modules of the Mica editor that the bridge uses.
- One version of the app opens websites with many versions of Mica. When `.mica/schema.json` names another version of the content format (`contentVersion`), or none, the app shows the website and changes nothing.
- `Sources/MicaContent`: runs the bridge in the JavaScript engine of iOS. `Workspace` is one website on the phone: its content, and in the files `Workspace+….swift` the library, the drafts and Publish. When a publish joins the changes of two people, the app checks the result before it sends anything.
- `Sources/MicaContent/Unfinished.swift`: what a form has and a file cannot have, such as a wrong address or a new entry that has no title or that a person still writes. It is in `.git/mica-unfinished` until it is correct, so it is still there when iOS ends the app.
- `Sources/MicaContent/Reader.swift`: a second engine, away from the main thread, for each question about the whole website: the lists, the titles of linked entries, the uses, the check before Publish. It keeps the documents in memory and reads a file again only when its time or size changes. The engine of the main thread reads only the open documents, so the size of the website does not slow down a form.
- `App`: the SwiftUI screens, in English and German. They draw what the bridge describes.
- `App/WebsitesMenu.swift`: the menu behind the icon of the website: the websites on this phone, and the settings. `App/AppPages.swift`: the pages about Mica, help, privacy and licences.
- `App/SiteIcon.swift` and `Sources/MicaContent/SiteIcon.swift`: the icon of a website. It comes from a `public` or `static` folder in its project, or from the website itself when a person gave its address. Without one, the app shows the first letters of the name.
- `App/Zoom.swift`: an image as large as the screen.
- `App/PreviewScreen.swift` and `Sources/MicaPreview`: a page of the website with the drafts, made on the phone. See [Preview.md](Preview.md).
- `Sources/MicaContent/Speech.swift`: the language of the app. A person chooses it on the page of the app, or in the settings of iOS: both write the same value. The texts change at once; what comes from iOS itself changes at the next start. `String(localized:)` is the one of this file, and a date, a number or a size needs `Speech.shared.locale`.
- `App/EntrySearch.swift`: the search and the filters above a list of entries, and above the choice of a linked entry. The filters come from the model, with the rules of the Mica editor (`packages/editor-ui/src/lib/list-view.ts`).
- `App/SiteSearch.swift`, `Sources/MicaContent/Search.swift` and `Bridge/search.ts`: the search in the whole website, at the top of its first page. It looks for all the words in the titles, in each field that has text, in the titles of the entries that a field links to, and in the names of the media files. The bridge gives the texts of the documents that changed, by the model. The index is only in memory, in the `Reader`.
- `App/FormScreen.swift`, `App/FormRows.swift`, `App/FieldView.swift`: the form as groups of rows, and the control for each kind of field. A list does not keep the views of its rows, so the page itself opens the screens of the rows (`Opener`). A larger control has a file of its own. A form with four parts or more and twelve fields or more opens with an overview (`App/FormOverview.swift`): each group of the model, and each list, text or file without a group, has a page of its own, and its row says what is in it. The menu at the title of such a page goes to another part. A list whose `itemLabel` is one choice asks for that choice first: the row comes with the answer. Any other new row opens at once, and it goes again when nobody writes anything into it.
- `App/ChoiceInput.swift`: the choice of a value or of a linked entry. When the entries have a place, the nearest ones come first: near the entry before it in the same list, else near this entry, else near the person when the app is already allowed to know that (`center(for:)` in `Editor.swift`). Else the values come first that other entries have most.
- `App/MainView.swift`: the tabs and the parts of the website, with the icons and the groups of the model (`groups` of `defineSite`). The four tabs are always the same: content, media, changes and search. A person can hold a part to make it a favourite: favourites come first, and a drag arranges them. The phone keeps them for each website, not the project.
- `App/PhotosInput.swift`, `App/Tiles.swift`: the files of a field. One image is a small picture beside its description, and several are tiles: hold one and drag it to its place. A tap opens the file, where people can choose another one, take a photo or remove it. A large album shows its start in the form, and all of it on a screen of its own.
- `App/LibraryView.swift`, `App/ImageView.swift`, `App/FilePicker.swift`: the images and the other files of the media library, as tiles or as a list: where each one is used, the choice of one for a field, and the delete of one that nothing uses.
- `App/RichTextScreen.swift`, `App/LinesView.swift`, `App/TextPieces.swift`, `Sources/MicaContent/RichText.swift`: the editor for formatted text, with its images, tables and blocks. An image or a block opens as a document of its own (`editPiece` in the bridge), so it has the same form as a field. The bridge reads and writes the Markdoc with the converter of the Mica editor (`packages/editor-ui/src/lib/markdoc.ts`), so both write the same file.
- `Sources/MicaGit/Site+Kept.swift`, `Sources/MicaContent/Workspace+Kept.swift`: the ways back. A version that loses in a conflict stays in `.git/mica-kept` for 30 days with its photos, and can become a draft again. So can a publication that the Git host does not take.
- `App/StatusView.swift`: the status of the website's repository, from the clone on the phone: the last contact, what is open, the last publications, and a report for a developer.
- `App/SettingsView.swift`: what belongs to the website and what belongs to the app, with the help, the privacy text and the licences. A person types the address of the website there, and the app then links to its pages. The paths come from the `url` options of the model.
- `App/Whereabouts.swift`, `App/EntryMap.swift` and `Sources/MicaContent/Place.swift`: places. A collection whose model has a `location` field gets a search around the person or around a part of the map, a map of its entries, and a new entry at the place of the person. The app asks for the location only when a person uses one of these.
- `App/Assistant.swift`: a new entry as a few questions. Each field that would stop a publish gets a screen of its own (`missing` in the bridge uses the same check as Publish), and then an overview offers the other fields, each with its description from the model. So the questions come from the model, and a value that the entry has already, such as a default or the date of a photo, is not a question. The entry is a file from Done on, so its ID comes from the whole title. People can skip a question, finish later, or change to the whole form. A long list of options starts with the values that the other entries have most. A field that links to a collection can make a new entry of it in the same sheet, and chooses it then.
- `Sources/MicaContent/PhotoFacts.swift`: a new entry from a photo. A collection whose model has an image field, and a date or a `location` field, offers it beside the empty entry. The app reads the date and the place in the photo and writes them into the first fields for them; a photo from the camera gets the time and the place of the phone. The photo in the content has no place in it. Without a title, the entry waits in the list until somebody finishes it.
- `App/Suggestions.swift` and `Sources/MicaContent/Translation.swift`: what the models on the iPhone suggest. The Translation framework (iOS 18) fills the empty plain texts of a language. Foundation Models (iOS 27, with Apple Intelligence) says what a photo shows: in English, because its sentences are best in English, and the Translation framework translates them. A suggestion fills only an empty field, has a hint until a person changes it, and never goes to the website without Publish. A phone that cannot do it does not show the buttons.
- `Share/ShareView.swift`, `Shared/Inbox.swift`: Mica in the share menu of iOS, for photos. It asks what happens with them: into the media library, or a new entry of a collection whose model has an image field. The share menu is a program of its own and cannot open the app, so the two use one folder (an app group): the app writes down where a photo can go, and takes the photos when it opens.
- `App/ListPage.swift`, `App/Pieces.swift`, `App/Inputs.swift`, `Shared/Theme.swift`, `Shared/Frames.swift`: the look. The app uses the lists, bars, sheets, menus, swipes, buttons, fonts and symbols of iOS 26, and Mica gives the colours (`docs/brand`), the logo and the words. The Lucide icons that a model can name are the ones of the editor. In a list that people can arrange, they hold a row and move it, as in the lists of iOS (`moves`). Such a row has its actions in the swipe, and no context menu: both need the same touch.
- `Vendor/libgit2`: [libgit2](https://github.com/libgit2/libgit2), built from its source as a part of the app. The source is not in this repository: `scripts/libgit2.sh` gets it at one fixed commit. `config` has the settings for iOS, without HTTPS and SSH. `transport` lets libgit2 use the connection of the app.

## Commands

Get the source of `libgit2`. Do this one time before you open the project in Xcode. The other scripts do it themselves:

    scripts/libgit2.sh

GitHub runs the checks, `format.sh --check` and a build for each pull request and on `main` (`.github/workflows/ios.yml`). It also makes the bundle again and compares it with the one in Git. It does not run `check-host.sh` and `check-speed.sh`, and not `check-ui.sh`: the simulator is too slow on a Mac of GitHub.

Check the way from a form to the Git host, against a temporary SSH server. The checks use the small invented website in `Fixture`:

    scripts/check.sh

Check the images in Git LFS, against a temporary SSH server and LFS server. It needs `git-lfs`:

    scripts/check-lfs.sh

Check the sign-in with GitHub and Git over HTTPS, against a temporary server that answers as GitHub does. It needs `git-lfs`:

    scripts/check-web.sh

Check the whole way with a real host. The script adds temporary deploy keys with `gh` or `glab` and removes them at the end. `--write` publishes a text and a photo, so use it only for a private test project with the website of `Fixture`:

    scripts/check-host.sh github.com/<owner>/<name> [--write] [--web]

`--web` goes over HTTPS with the access of `gh`, and adds no keys.

Tap through the demo on a new iPhone in the simulator: a change, a new entry, an incorrect value, the preview, and the largest text. The steps are in `UITests`. `testflight.sh` runs it before each upload:

    scripts/check-ui.sh

Open and save each document of any website with Mica. No file may change:

    scripts/check-forms.sh <folder of a website>

Measure each step with a large website. Without a folder, the script invents one. A step that keeps the screen waiting too long is a failure:

    scripts/check-speed.sh [<folder of a website>]

Make the bridge, the models of `Fixture` and `Demo`, the licence texts and the preview of the demo again after a change in `Bridge`, to a `model.ts`, to the templates in `Demo/src` or to the core. Run `rush build` first. Commit the result. `bundle.sh` needs zsh. It also runs on Linux (on Windows, in WSL), and gives the same `mica.js` there. Without Swift, it leaves the licence texts as they are:

    scripts/bundle.sh
    scripts/demo-preview.sh

Give the Swift files the form of `.swift-format`, with the formatter of Xcode. `--check` changes nothing and fails for a file with another form:

    scripts/format.sh [--check]

Draw the pictures and the slides of the demo again. No other person has rights in them. The portraits are those of `examples/portfolio` (see its `IMAGES.md`):

    swift scripts/demo-art.swift Demo/content/media

Take the icons that a model can name, the logo and the launch screen's colour from the Mica editor and the brand book again. Run `rush install` first:

    node scripts/icons.mjs

Build the app and send it to TestFlight. `--local` signs the app and sends nothing:

    scripts/testflight.sh [--local]

The script uses the Apple account of Xcode. To use it when nobody is at the Mac, set `ASC_KEY_PATH`, `ASC_KEY_ID` and `ASC_ISSUER_ID` for an App Store Connect key. Do not keep the key in this folder. Internal testers get each build at once. Testers outside the team get a build only after somebody submits it in App Store Connect and Apple has checked it. The texts for this are in `TestFlight.md`.

## The registration at GitHub

The sign-in needs a GitHub App. Without one, the app shows only the way with a key. The registration has these values:

- Callback URL: `build.mica.app://github`.
- Setup URL: `https://mica.build/app/github/`, also after an update. GitHub accepts only a web address there, and this page of `sites/website` opens the app.
- Permission: `Contents`, read and write. No webhook.
- Visibility: public. Only then can other accounts install it.
- Optional feature "User-to-server token expiration": off, so that the sign-in does not end. A person can end it in the app or at GitHub.

The build settings `MICA_GITHUB_ID` (the client ID) and `MICA_GITHUB_SLUG` (the name in the address of the GitHub App) are in the project. `scripts/testflight.sh` takes `MICA_GITHUB_SECRET` from the environment. GitHub wants this client secret also from an app on a phone. Each copy of the app contains it, so it does not protect a person: GitHub sends the answer of a sign-in only to the callback URL, and only the app that started the sign-in has the verifier (PKCE).

A debug build signs in at the server of `check-web.sh` when it starts with `-github <address>`.

## Limits

- The app sees that a change is not on the website yet, but not why a build failed.
- The text editor does not change a code block: it stays in the text as it is. A text with parts that the Mica editor cannot show either is edited as its Markdoc source.
- The app does not change the ID of a saved entry.
- After a restart of the phone, the app sends nothing in the background until somebody unlocks the phone.
- It does not move or rename a file of the library.
- The German messages of the validation are the ones of the Mica editor (`packages/editor-ui/src/lib/german-messages.ts`). A message that is not there stays in English.
- When two people add different files with the same name at the same moment, the app asks whose version wins, and both entries then show that one.
- The Git host is gitlab.com or github.com. The sign-in is only for GitHub, and one person at a time.
- A host that builds only after a change of some files, such as a workflow with `paths`, does not build after "Publish again".
- With a key, the app does not know the address of the person: the commits have `phone@example.invalid`. Vercel refuses to build such a commit when the project is private and on its Hobby plan. Use the sign-in with GitHub there.
- An organisation can want that an owner allows the GitHub App first.
- The app cannot open a pull request or sign a commit. When a rule of the project needs that, the host refuses the change, and the app says so.
- An image or a block inside a formatted text is not kept while a value in it is not correct.
- When two people change the same part of an entry, one version wins for all files that both changed. The other one stays on the phone for 30 days.
- For an image that two people changed, the app shows both versions only as a name.
- When a page template of a website never ends, the app stops waiting for it. WebKit then ends its process, but the WebKit of macOS 27.0 does not: the process works on until the app ends. We have not checked this on an iPhone with an older iOS.
- The bundle has a fixed version of the core. A website with a newer format needs a new app.

Use only a private test project. A deploy key and the sign-in can change the whole repository.
