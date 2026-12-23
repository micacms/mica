# 52. The blocks field stores flat items, each with a key and the name of its block

**Status:** Accepted. Adds to [49](0049-blocks.md) and [51](0051-blocks-in-the-model.md).

## Context

A blocks field stores a list of items that name their block. The stored form freezes at 1.0. A website reads the items as they are stored, and a person reads them in a diff. A model can lose a block that the content still uses, and an older Mica can read content with a block that it does not know.

## Decision

- An item is `{ "_key": …, "_block": …, …values }`. The values are beside `_block`, not in an object of their own. No field can have a name that starts with `_`.
- Each item has a key, also a block without rich text. A repeater row has a key only when it holds rich text. The key names the `.mdoc` files of the item, and it tells a moved block from a new one.
- The fields in a block can be localized. The list cannot: each language has the same blocks in the same order.
- A blocks field is in a collection, a singleton or an object of one. It is not in a repeater, for the same reason that it is not in a block ([51](0051-blocks-in-the-model.md)).
- An item whose block the field does not permit stays in the file as it is, with its rich text. A draft can hold it. Publish, `mica check` and the build refuse it and name the block.
- A block with an unknown field kind or option makes each collection and singleton that uses it read-only ([17](0017-an-unknown-field-makes-its-collection-read-only.md)).
- `defineSite` puts the permitted definitions into the field in memory, as it puts the locales into a localized field. The manifest holds only the names.
- The website gets typed items that `_block` tells apart. It does not get the key. Mica gives no component.

## Consequences

- A template passes an item to a component: `{part._block === "quote" && <Quote {...part} />}`.
- A page with different blocks in each language is not possible. A site uses one entry for each language for that.
- A path in the content, such as `parts.0.text`, does not say which block it is in. A function that has only the model and a path tries each permitted block.
- Change this decision when: sites need different blocks in each language.
