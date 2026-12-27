# 58. The manifest names the version of the content format

**Status:** Accepted. Adds to [16](0016-the-manifest-is-committed.md).

## Context

A self-hosted Mica and the local editor have the version of the website, because one project updates both. The iPhone app ([57](0057-an-experimental-iphone-app.md)) does not: one version of the app opens many websites, and the App Store updates it by itself. An app that writes a value in a form that the website's Mica does not read breaks its build. `protocolVersion` does not help: it is about the form of the manifest, and the manifest can stay the same while the form of a stored value changes.

## Decision

- `.mica/schema.json` has `contentVersion`, the version of [the content format](../content-format.md) that the website's `@micacms/astro` reads. It is a number of its own, not the version of a package, so a release changes it only when the form of a stored value changes.
- A reader with another version opens the website, and all of it is read-only, with the reason.
- A manifest without `contentVersion` has version 1. The iPhone app also looks at the media values and the places in the content, because Mica before 0.17 stored them in another form and has no `contentVersion` either.
- The app does not write the forms from before version 1. From Mica 1.0 on, the content format stays the same for all of 1.x, so one app supports each of these websites.

## Consequences

- The first build with this key changes the committed manifest of each website one time.
- A new field kind or option needs no new version: an unknown one makes only its own part read-only ([17](0017-an-unknown-field-makes-its-collection-read-only.md)).
- Change this decision when: the app must write more than one version of the format.
