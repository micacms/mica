# 57. The iPhone app talks to the Git host directly

**Status:** Accepted. The state of the app and its versions are in [65](0065-the-iphone-app-is-in-public-beta.md).

## Context

A person who changes a price or a photo often has only a phone. The local editor needs a computer and a terminal, and the self-hosted Mica needs a server and a sign-in that ends.

## Decision

- `apps/ios` is a native app in Swift. It keeps a shallow Git clone on the phone and pushes to the Git host. A phone can have several websites on gitlab.com and github.com, and each has its own clone.
- The app opens a project in one of two ways. Over SSH, it uses a deploy key that the phone makes, one for each project. Over HTTPS, it works as a person who signed in to GitHub, through a GitHub App that can only read and write the content of the projects that this person chooses. The access does not end by itself, as a deploy key does not. The app needs no Mica server.
- The app sends a published change in the background when iOS permits it. For this, it can read a deploy key while the phone is locked, after the first unlock.
- The app contains a demo website, which has its own Git host in its folder. A person can try the app with no project and no network.
- The app draws its forms from `.mica/schema.json`, as the editor does. Nothing in it is made for one website. The rules of the model stay in `@micacms/core`: a bundle of it runs in JavaScriptCore, and Swift only draws and stores.
- Media in Git LFS ([11](0011-git-lfs-for-media.md)) stay pointers in the project folder. The app has its own small client for the LFS batch API, because `git-lfs` does not run on a phone. It uses the same deploy key or the same sign-in as Git, sends new files before each push, and gets an image when a screen shows it.
- The app is in this repository, because it uses the internal entry point of the core, which can change in each version.
- The app is not a Rush project and has its own version. An npm release does not wait for it.
- Git is `libgit2`, built from its source at one fixed commit, with no HTTPS and no SSH. The connection is SwiftNIO SSH of Apple or the web connection of iOS, both on the encryption of iOS. The app contains no OpenSSL: OpenSSL needs an update for each security defect, and the App Store has more rules for an app with encryption of its own.

## Consequences

- The bundle `mica.js` is generated and committed, so that Xcode builds the app without Rush. After a change to the core and after each release, somebody must run `scripts/bundle.sh`.
- CI runs the checks and an unsigned build on a Mac of GitHub (`.github/workflows/ios.yml`). It signs nothing and sends nothing to Apple.
- Somebody must run `scripts/libgit2.sh` before Xcode can build the app. A new version of `libgit2` is a new commit in that script.
- SwiftNIO SSH knows Ed25519 and ECDSA host keys, and no RSA. A Git host with only an RSA key does not work.
- Nobody knows when iOS starts the app for a change that waits. The app says so, and sends the change at once when somebody opens it.
- A deploy key and the sign-in can change the whole repository, not only the content.
- GitHub wants a client secret for the sign-in, and each copy of the app contains it. PKCE and the fixed callback URL protect the sign-in, and not this secret.
- Change this decision when: the app needs a Git host that it cannot reach directly.
