# 59. A build names the commit of its content

**Status:** Accepted

## Context

Publish is a push ([1](0001-git-is-the-source-of-truth.md)), and the host then builds the website. A build can take minutes, and it can fail. The person who published sees nothing of that: a deploy key opens only the repository, and Mica has no build webhook. An access token for the build state would be one more secret for each host, and it would not help for a build that runs somewhere else.

## Decision

- `micaPreview()` of `@micacms/astro` writes `mica.json` to the root of each build, with one key: `{ "commit": "<hash>" }`. It is the commit of the checkout that the content root is in. With the content in a submodule ([12](0012-content-in-a-git-submodule.md)), it is the commit of the submodule.
- An editor reads this file from the website after a Publish. The change is on the website when its commit is in the history of the commit in the file. So a later build also counts, when somebody else published in the meantime.
- The iPhone app ([57](0057-an-experimental-iphone-app.md)) does this when a person gave the address of the website. It says that the website is being updated, that the change is there, or, after 20 minutes, that the update can have failed. A person can then publish again: the app pushes a commit without a change, and the host builds the website again. This needs no access to the host of the website and no build webhook.
- Without the file, the app says what it knows: the change is published.
- It is a file of the static build, not a content API. It holds no content, and no build reads it.

## Consequences

- The commit hash of the content is public. It opens nothing: a person without access to the repository cannot read the commit.
- A build without Git, or without the `.git` folder, has no file. The build says so and does not fail.
- The app does not know why a build failed. The Git host or the hosting shows that.
- A website without `micaPreview()` in its Astro config has no file.
- Change this decision when: the hosts give the state of a build to a deploy key.
