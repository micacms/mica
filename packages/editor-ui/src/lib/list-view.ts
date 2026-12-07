/**
 * How an editor sees a collection's list: its columns, its order and its
 * filters. The model sets the defaults: the `listed` fields are the columns,
 * `listed: "optional"` offers more, and `defaultSort` is the order. Each editor
 * can choose otherwise, and the browser keeps the choice for the collection.
 *
 * All of it works on the list the editor already has: the server sends the
 * values of the listed and the optional columns (docs/adr/0046-list-columns-sorting-and-filters.md).
 */

import { compareEntries, isLocalizedObject, singleValue, type AnyField, type Collection, type FieldMap } from "@micacms/core/internal";
import type { LocationQuery } from "vue-router";

/** The title's column in a sort: a key that a field does not have. */
export const TITLE_COLUMN = "@title";

export interface ListSort {
  field: string;
  direction: "asc" | "desc";
}

/** An editor's choice for one collection's list. Absent parts follow the model. */
export interface ListPreferences {
  columns?: string[];
  sort?: ListSort;
}

/** An entry as the list holds it. */
export interface ListEntry {
  id: string;
  position: number;
  title: string;
  data: Record<string, unknown>;
}

/** The storage key of a collection's choice. */
export function preferencesKey(collection: string): string {
  return `mica:list:${collection}`;
}

/** Reads a stored choice; anything that is not one is no choice. */
export function readPreferences(raw: string | null): ListPreferences {
  if (!raw) return {};
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!value || typeof value !== "object") return {};
  const { columns, sort } = value as Record<string, unknown>;
  const result: ListPreferences = {};
  if (Array.isArray(columns) && columns.every((column) => typeof column === "string")) result.columns = columns;
  if (isSort(sort)) result.sort = sort;
  return result;
}

function isSort(value: unknown): value is ListSort {
  if (!value || typeof value !== "object") return false;
  const { field, direction } = value as Record<string, unknown>;
  return typeof field === "string" && (direction === "asc" || direction === "desc");
}

/** What the collection offers: the model's columns, then its optional ones, without the title, which has its own. */
export function offeredColumns(listed: readonly string[], optional: readonly string[], titleField: string | null): string[] {
  return [...new Set([...listed, ...optional])].filter((key) => key !== titleField);
}

/**
 * The columns the list shows, in the model's order. A field that the model no
 * longer offers drops out of a stored choice.
 */
export function shownColumns(preferences: ListPreferences, listed: readonly string[], optional: readonly string[], titleField: string | null): string[] {
  const offered = offeredColumns(listed, optional, titleField);
  if (!preferences.columns) return listed.filter((key) => key !== titleField);
  const chosen = new Set(preferences.columns);
  return offered.filter((key) => chosen.has(key));
}

/**
 * The editor's own order, if it can still be applied: by the title or by a
 * column the collection offers. Null means the model's order, which is the
 * order the server sends.
 */
export function chosenSort(preferences: ListPreferences, offered: readonly string[]): ListSort | null {
  const sort = preferences.sort;
  if (!sort) return null;
  return sort.field === TITLE_COLUMN || offered.includes(sort.field) ? sort : null;
}

/**
 * The order after a click on a column's header: the column ascending, or the
 * other way when it is the order already. The model's own order is stored as
 * no choice, so that a change of the model reaches the editor.
 */
export function nextSort(current: ListSort | null, modelSort: ListSort | null, field: string): ListSort | null {
  const now = current ?? modelSort;
  const next: ListSort = now?.field === field ? { field, direction: now.direction === "asc" ? "desc" : "asc" } : { field, direction: "asc" };
  return modelSort && modelSort.field === next.field && modelSort.direction === next.direction ? null : next;
}

/** The entries in the editor's order. An empty value goes last; equal values keep the manual order. */
export function sortEntries<T extends ListEntry>(entries: readonly T[], sort: ListSort | null, fields: FieldMap): T[] {
  if (!sort) return [...entries];
  const compare = compareEntries({ fields, defaultSort: sort } as unknown as Collection);
  const byTitle = sort.field === TITLE_COLUMN;
  return entries
    .map((entry) => ({ entry, position: entry.position, data: byTitle ? { [TITLE_COLUMN]: entry.title } : entry.data }))
    .sort(compare)
    .map((item) => item.entry);
}

/** The kinds of fields a list filters by. */
export type FilterKind = "select" | "boolean" | "relation" | "date";

/** The field of one value: the first locale's field for a localized field. */
function valueField(field: AnyField | undefined): AnyField | undefined {
  return field?.kind === "object" && isLocalizedObject(field) ? Object.values(field.fields)[0] : field;
}

/** How the list filters by a field, or null for a field it does not filter by. */
export function filterKind(field: AnyField | undefined): FilterKind | null {
  const kind = valueField(field)?.kind;
  return kind === "select" || kind === "boolean" || kind === "relation" || kind === "date" ? kind : null;
}

export interface FilterChoice {
  value: string;
  label: string;
}

/** The values of one entry's field, as the filter compares them. */
function filterValues(entry: ListEntry, key: string, field: AnyField | undefined): string[] {
  const value = singleValue(field, entry.data[key]);
  const kind = filterKind(field);
  if (kind === "boolean") return [String(value === true)];
  const values = (Array.isArray(value) ? value : [value]).filter((one) => one !== null && one !== undefined && one !== "");
  // A date by its year: "2024-05-01" and "2024-05-01T08:00:00+02:00" alike.
  if (kind === "date") return values.map((one) => String(one).slice(0, 4));
  return values.map(String);
}

/**
 * The choices of a filter: a select's options, yes and no, the entries a
 * relation points to and the years of a date, of the entries that have them.
 */
export function filterChoices(entries: readonly ListEntry[], key: string, field: AnyField | undefined): FilterChoice[] {
  const kind = filterKind(field);
  if (!kind) return [];
  if (kind === "boolean") return [{ value: "true", label: "Yes" }, { value: "false", label: "No" }];
  const present = new Set(entries.flatMap((entry) => filterValues(entry, key, field)));
  const inner = valueField(field);
  if (inner?.kind === "select") {
    return inner.options.filter((option) => present.has(String(option.value))).map((option) => ({ value: String(option.value), label: option.label }));
  }
  const values = [...present].sort((a, b) => a.localeCompare(b));
  // The newest year first.
  if (kind === "date") values.reverse();
  return values.map((value) => ({ value, label: value }));
}

/** The entries that have each filter's value. */
export function filterEntries<T extends ListEntry>(entries: readonly T[], filters: Readonly<Record<string, string>>, fields: FieldMap): T[] {
  const active = Object.entries(filters).filter(([key, value]) => value !== "" && filterKind(fields[key]));
  if (active.length === 0) return [...entries];
  return entries.filter((entry) => active.every(([key, wanted]) => filterValues(entry, key, fields[key]).includes(wanted)));
}

/** The prefix of a filter in the address: `?filter.region=bern`. */
export const FILTER_PREFIX = "filter.";

/** The filters in the address, by field key. */
export function filtersOf(query: LocationQuery): Record<string, string> {
  const filters: Record<string, string> = {};
  for (const [name, value] of Object.entries(query)) {
    if (name.startsWith(FILTER_PREFIX) && typeof value === "string" && value !== "") filters[name.slice(FILTER_PREFIX.length)] = value;
  }
  return filters;
}
