# 65. The iPhone app is in public beta, with a version of its own

**Status:** Accepted. Replaces the items for the state of the app in [57](0057-an-experimental-iphone-app.md) and [64](0064-a-public-beta-before-1-0.md).

## Context

Everybody can install the app through a public link of TestFlight. People use it on their real websites, so they must know what they can expect. The app and the npm packages reach people in different ways: TestFlight updates the app, and the owner of a website updates the packages.

## Decision

- The app is in public beta. It is not a part of Mica 1.0, and the version rules of [64](0064-a-public-beta-before-1-0.md) are not for it.
- The app has a version of its own. A release of Mica does not change it, and a release of the app does not wait for one.
- A large new function gives the app a new version number. Each other change is only a new build. The first version in the App Store is 1.0.
- The app opens websites with many versions of Mica. The version of the content format decides whether it can change the content ([58](0058-the-manifest-names-the-version-of-the-content-format.md)).
- Only the newest version of the app gets fixes. Support is best effort, as in [34](0034-a-hobby-project-without-audits.md).

## Consequences

- A build in TestFlight ends after 90 days. Somebody must upload a new one before that, or the testers cannot open the app.
- The version of the app says nothing about the version of Mica that a website needs. The guide on mica.build says it.
- Change this decision when: the app is in the App Store.
