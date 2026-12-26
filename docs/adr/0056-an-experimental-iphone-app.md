# 56. The iPhone app is experimental, and talks to the Git host directly

**Status:** Accepted

## Context

A person who changes a price or a photo often has only a phone. The local editor needs a computer and a terminal, and the self-hosted Mica needs a server and a sign-in that ends.

## Decision

- `apps/ios` is a native app in Swift. It keeps a shallow Git clone on the phone and pushes to the Git host over SSH, with a deploy key that the phone makes. A phone can have several websites on gitlab.com and github.com, and each has its own clone and its own key. The app needs no Mica server.
- The app sends a published change in the background when iOS permits it. For this, it can read a deploy key while the phone is locked, after the first unlock.
- The app contains a demo website, which has its own Git host in its folder. A person can try the app with no project and no network.
- The app draws its forms from `.mica/schema.json`, as the editor does. Nothing in it is made for one website. The rules of the model stay in `@micacms/core`: a bundle of it runs in JavaScriptCore, and Swift only draws and stores.
- Media in Git LFS ([11](0011-git-lfs-for-media.md)) stay pointers in the project folder. The app has its own small client for the LFS batch API, because `git-lfs` does not run on a phone. It asks for access over SSH with the same deploy key, sends new files before each push, and gets an image when a screen shows it.
- The app is in this repository, because it uses the internal entry point of the core, which can change in each version.
- The app is not a Rush project and has its own version. An npm release does not wait for it.
- The binaries of `libgit2`, `libssh2` and OpenSSL are not in the repository. The package names one commit of swift-libgit2 and a checksum for each file.
- The app is experimental and is not a part of 1.0.

## Consequences

- The bundle `mica.js` is generated and committed, so that Xcode builds the app without Rush. After a change to the core, somebody must run `scripts/bundle.sh`.
- CI does not build the app. `apps/ios/scripts/check.sh` needs a Mac.
- The project depends on others for new builds of OpenSSL. This must change before people outside the project get the app.
- Nobody knows when iOS starts the app for a change that waits. The app says so, and sends the change at once when somebody opens it.
- A deploy key can change the whole repository, not only the content.
- Change this decision when: the app becomes a supported part of Mica.
