# 51. The model holds the blocks by name, and a block holds no blocks field

**Status:** Accepted. Adds to [49](0049-blocks.md).

## Context

The blocks field and rich text use the same block definitions ([49](0049-blocks.md)). A definition can be a value that each field imports, or an item of the model that a field names. With imported values, the manifest repeats a definition for each field that uses it. A block that holds blocks makes a tree of any depth, with a form, a diff and a file name for rich text at each level.

## Decision

- `defineSite({ blocks: { quote: block({ … }) } })` holds the definitions. A field names a block by its key, as a relation names a collection or a reference set. The manifest holds each definition one time.
- A block name is lowerCamelCase, and it is not one of Markdoc's own tags, because in rich text the name is the tag. Blocks have a namespace of their own.
- The card is data in the definition: `icon`, `titleField`, `summaryFields` and `thumbnailField`. The title and the summary come from fields with a value of one line of text. The thumbnail comes from a media field that accepts images.
- An icon is a name from a set in `@micacms/core`, not the name of an icon in a library. The editor chooses the drawing. Collections and singletons use the same set for the editor's menu.
- A block does not hold a blocks field.
- An unknown field kind or option makes the values of its block read-only ([17](0017-an-unknown-field-makes-its-collection-read-only.md)). A reader leaves out a part of the card that it cannot use, with a warning, because no stored value depends on the card.

## Consequences

- Mica can add an icon, or a field kind for the title, without a break. It cannot remove one.
- The type of a value with blocks comes from the site, not from the field alone.
- A blocks field has one level of blocks. A repeater in a block gives a list inside it.
- Change this decision when: sites need columns or tabs whose parts are blocks.
