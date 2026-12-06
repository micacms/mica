/** The pages of a long list: a list of many entries shows one page at a time. */

/** Rows on one page of a list. */
export const PAGE_SIZE = 50;

export interface Page<T> {
  /** The items on the page. */
  items: T[];
  /** The page, from 1: the wanted one, kept between 1 and the last page. */
  page: number;
  pages: number;
  /** The place of the first and the last item on the page, from 1; 0 for an empty list. */
  first: number;
  last: number;
}

/** One page of `items`. A page beyond the end, such as after a search, gives the last page. */
export function pageOf<T>(items: readonly T[], wanted: number, size = PAGE_SIZE): Page<T> {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const page = Math.min(Math.max(1, Math.floor(wanted) || 1), pages);
  const start = (page - 1) * size;
  const slice = items.slice(start, start + size);
  return { items: slice, page, pages, first: slice.length > 0 ? start + 1 : 0, last: start + slice.length };
}
