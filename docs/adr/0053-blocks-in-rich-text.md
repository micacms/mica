# 53. A block in rich text is a Markdoc tag with its values as attributes

**Status:** Accepted. Adds to [49](0049-blocks.md) and [51](0051-blocks-in-the-model.md).

## Context

A rich-text field can permit blocks ([49](0049-blocks.md)). The form of the tag freezes at 1.0. Mica must read the values in a tag to check them, to find their links and to give them to the website. A reader that differs from Markdoc in one detail, such as an escape or a code block, would check something else than the website shows.

## Decision

- A field names its blocks: `richText({ blocks: ["quote"] })`. It is in a collection, a singleton or an object of one, as a blocks field is ([52](0052-blocks-field.md)).
- A value is an attribute of the tag, in Markdoc's own syntax, also a list and an object. An empty value is left out. With more than one attribute, each has a line of its own.
- The value of the block's rich-text field is the text between the tags. A block with two rich-text fields, or with one in an object or in a repeater, cannot be in rich text.
- A block is on lines of its own at the top level of the text. It has no key: nothing outside the text names it.
- A localized field has one value in a tag, because the text itself has a language.
- A path is written from the folder of the entry, or with `/` from the content root, as in `index.json`. A new ID of the entry does not change the text.
- `@micacms/core` depends on `@markdoc/markdoc`, the parser of the website and of the editor. Mica writes only the tag that changes, with the line ends of the text. It does not write a tag that holds something which the values do not have, such as a variable or a text without a field.
- A value of a wrong type is refused in a draft too, as in `index.json`. A tag at a wrong place, or one that Markdoc cannot read, stays in a draft; Publish, `mica check` and the build refuse it. A tag that is not a permitted block is the website's own.
- The loader reads the blocks and gives them in `_mica.blocks`, checked, with their images. `<RichText>` puts the website's components between the HTML. It has an entry point of its own: Astro builds the script of each component that an entry point exports, and the map component needs `maplibre-gl`.
- In the editor, a block is a card in the text with the form of a blocks field. The card is a node that holds the values of the tag, and all events in it belong to its form. So it moves with its arrows, not by a drag.
- A text with a tag that Mica cannot write again without a loss is read-only in the editor.

## Consequences

- One component shows a block of a blocks field and a block in rich text: it gets the same props.
- `renderRichText` gives a string, so it leaves the blocks out, with a warning.
- Each form in the editor loads the parser, about 49 kB gzip.
- An editor cannot upload a file in a block of a new entry before they create it: the path in the tag is from the entry's folder, whose name can still change.
- A block that an editor copies into the text of another entry keeps its path `media/…`, which then names a file of that entry. An image in rich text has the same limit.
- A change of a long text in a tag is one long line in a diff.
- Change this decision when: sites need a block in a list or in a line of text.
