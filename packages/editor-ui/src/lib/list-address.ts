/**
 * A list's part of the editor's address: `?q=` for the search, `?page=` for the
 * page, `?missing=` and `?filter.<field>=` for the filters.
 */

import type { LocationQuery } from "vue-router";

import { FILTER_PREFIX } from "@/lib/list-view";

/**
 * The address without the list's search, page and filters. The list follows
 * them itself: a new page, search or filter must not mount the view again, which would
 * read the whole collection and clear the search box.
 */
export function withoutListState(query: LocationQuery): LocationQuery {
  const { q: _q, page: _page, missing: _missing, ...rest } = query;
  return Object.fromEntries(Object.entries(rest).filter(([name]) => !name.startsWith(FILTER_PREFIX)));
}
