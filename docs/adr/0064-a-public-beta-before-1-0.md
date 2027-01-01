# 64. A public beta before 1.0: a patch breaks nothing, and content can always move

**Status:** Accepted. Replaces the item for changes before 1.0 of [31](0031-support-policy.md). Its item for the iPhone app is replaced by [65](0065-the-iphone-app-is-in-public-beta.md).

## Context

Mica needs people who use it on their own websites, to learn what is missing before the contracts freeze. They accept changes, but they must know when a change can break their website, and that their content is not lost. Compatibility code for each old shape is more than one maintainer can keep.

## Decision

- Until 1.0, Mica is a public beta.
- The parts that count are the public surface of [30](0030-semver-covers-the-public-surface.md). A change to how a self-hosted Mica or its live preview must be set up counts too.
- A patch version contains no breaking change. A website, its content and its deployment need no change for it.
- A minor version can contain a breaking change. The changelog names it, and says who must do what before the update.
- Content that a beta version wrote can always move to the next version. When its files must change, a guide in `packages/astro/setup/` tells a person or a coding agent how, with a script where one helps.
- Mica has no command and no reader for an old shape.
- What is experimental is outside these rules and says so where people use it: the plugin contract ([47](0047-plugins.md)) and the iPhone app.
- Support is best effort, as in [34](0034-a-hobby-project-without-audits.md). Fixes go into the next release only.

## Consequences

- A fix that needs a change in a deployment waits for a minor version, or makes one.
- A person who skips versions follows the guides in order.
- The change file of a breaking change has the type `minor`, also for a private project such as the preview image.
- Change this decision when: 1.0 ships.
