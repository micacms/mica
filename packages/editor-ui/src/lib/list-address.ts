/** A list's part of the editor's address: `?q=` for the search and `?page=` for the page. */

import type { LocationQuery } from "vue-router";

/**
 * The address without the list's search and page. The list follows them
 * itself: a new page or a new search must not mount the view again, which would
 * read the whole collection and clear the search box.
 */
export function withoutListState(query: LocationQuery): LocationQuery {
  const { q: _q, page: _page, ...rest } = query;
  return rest;
}
