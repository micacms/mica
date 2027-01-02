# 66. An image in rich text is a Markdown image

**Status:** Accepted. Replaces the decision of [49](0049-blocks.md) for an image in rich text.

## Context

[49](0049-blocks.md) plans a tag for each image in rich text, so that it can hold a media value ([48](0048-media-values-and-providers.md)). A file of the media library needs only its path, an alternative text and perhaps a title. A Markdown image holds all of these. Only an image of an external provider needs more, and no such provider exists yet.

## Decision

- An image of the media library in rich text is a Markdown image: `![A valley](/media/posts/hello/valley.jpg)`.
- A caption or a layout is a block of the website's model.

## Consequences

- People can bring their Markdown texts, and other Markdown tools show the images.
- An image in a field and an image in rich text have two shapes.
- Rich text cannot hold an image of an external provider, as a media field cannot ([67](0067-mica-has-no-plugins.md)). A form for it would be an addition, and existing texts would stay as they are.
- Change this decision when: each image in a text needs more than a path, an alternative text and a title.
