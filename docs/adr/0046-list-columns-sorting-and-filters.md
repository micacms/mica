# 46. The model sets a list's columns and order; each editor can choose others

**Status:** Accepted. Adds to [45](0045-lists-above-the-scale-target.md).

## Context

Record 45 made long lists fast: the server sends what a list shows, a page at a time. A list of hundreds of entries still shows them in one order, with the same columns for everyone. To find the tours of one region, or the oldest news, an editor searches or pages through the list. The columns that the model can offer are few, because each one makes every list item larger.

## Decision

- The model sets the defaults. A field with `listed: true` is a column, and `defaultSort` is the order. A field with `listed: "optional"` is a column that the list offers, and does not show until an editor adds it.
- A list item has the values of the listed and the optional columns, as well as the fields of the page's address.
- An editor can sort by the title or a shown column with a click on its header: ascending, descending, then the model's order again. They can hide listed columns and add optional ones. The browser keeps the choice for the collection, in `localStorage`, as far as it differs from the model. The editor's order is not the model's: a collection's order stays in `defaultSort` and `_order.json`.
- An editor can filter by the value of a select, yes/no, relation or date column: a relation by the ID it points to, a date by its year. The filters are in the address, as the search and the page are, so that the way back from an entry comes to the same entries.
- The editor sorts and filters the list it already has. The server still sorts by `defaultSort` and searches.
- A collection in manual order can change its order only in that order, without filters.

## Consequences

- No server work and no new endpoint: sorting and filtering 1,500 entries in the browser is instant.
- Each optional column makes each list item larger. A model offers the columns that editors sort or filter by, not every field.
- A choice made in one browser is not in another. A column that the model no longer offers drops out of the choice, and one that it lists later shows.
- An older Mica shows an optional column as a listed one.
- Change this decision when: editors need to share a view, or a list must sort by a value that is not a column. Then the order and the filters go to the server.
