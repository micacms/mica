# 67. Mica has no plugins

**Status:** Accepted. Replaces [47](0047-plugins.md), the decisions of [48](0048-media-values-and-providers.md) for an external file and its provider, and the decision of [49](0049-blocks.md) for the blocks of a plugin.

## Context

The wishes behind plugins are different things: a check of the texts, a second source of media, a new field type, a list from another system. They share only a name. A contract for all of them freezes at 1.0, before a second plugin has proved it. For a plugin, an operator needs an image of their own, and its code runs with Mica's rights. The iPhone app must not load code that changes what it does, so a plugin could not do the same there.

## Decision

- Mica loads no code of others. There is no plugin contract in the model, the manifest, the server or the editor.
- A feature that many websites need is a part of Mica, and does the same in the web editor and in the iPhone app.
- A media value names a file in the content repository. It has a `path`, and no other form.
- A website has other ways to extend its model: a function that returns fields, blocks ([49](0049-blocks.md)), and reference sets for the data of another system ([19](0019-links-and-reference-data.md)).

## Consequences

- The editor has no spell check of its own. The browser and the phone check the texts, and do not know the words of the website.
- A new field type, a new option and a new source of media can come in a 1.x minor. An older Mica makes only the parts that use them read-only ([17](0017-an-unknown-field-makes-its-collection-read-only.md)).
- A website with a rare need asks for a feature, or does the work in its own build.
- Change this decision when: several websites need features that do not belong in Mica.
