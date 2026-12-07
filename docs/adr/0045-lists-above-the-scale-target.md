# 45. Lists send what they show, a page at a time, and search on the server

**Status:** Accepted. Adds to [27](0027-scale-target.md) and replaces its search in the browser. [46](0046-list-columns-sorting-and-filters.md) adds sorting, filters and optional columns.

## Context

Record 27 said what to do when an adopter is above the target: measure their shape first. One adopter has 1,482 entries in one collection, 408 entries with about 6,000 media files in another, and about 12,000 files in the content tree. The server answered each view in less than half a second. The time went elsewhere:

- A list sent every value of every entry: 1.7 MB for 408 entries, 1.25 MB for 1,482. The editor showed all rows, and each relation picker got the same list.
- In `astro dev`, each save read and parsed the whole collection again, about one second, for one changed entry. Autosave ([36](0036-the-editor-saves-by-itself.md)) does this after each pause in typing.
- Each open preview loads its page again after a save ([37](0037-live-preview.md)). With 20 forms open, one save rendered 20 pages, also in hidden tabs.

## Decision

- A list item has the ID, the title, the listed fields and the fields of the page's address. On a multilingual site, it also has the count of missing translations for each locale. The server sorts all entries, as before.
- Search is on the server (`?q=`). It finds the text in the title, the ID or any value, as the search in the browser did. The editor asks after a pause in typing.
- A list shows 50 entries on a page. The page and the search are in the address, so that the way back from an entry comes to the same entries. A collection in manual order shows all its entries, so that each one can move.
- In `astro dev`, a save reads and parses only the entries that it changed. The entries that move in the order get their new `_mica.position`. A new, deleted or renamed entry, a media file, which another entry can show, or a change to the order file, reads the whole collection.
- The preview unloads its page while it is folded away, or while its tab stays hidden for 30 seconds.

## Consequences

- A list of 1,482 entries is 241 KB, and a save in `astro dev` parses one entry.
- Each search reads the collection on the server. That is about 0.1 seconds at the size above.
- The list cannot show a value that is not listed or in the address. A new column needs `listed` in the model, or `listed: "optional"` ([46](0046-list-columns-sorting-and-filters.md)).
- A preview tab that comes back after 30 seconds loads its page again, at the form's page.
- Change this decision when: a collection is so large that reading it for each list or search is slow. Then add an index of titles and links on the server.
