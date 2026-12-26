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

import { byName, t } from "@/lib/language";

/** The title's column in a sort: a key that a field does not have. */
export const TITLE_COLUMN = "@title";

export interface ListSort {
  field: string;
  direction: "asc" | "desc";
}

/**
 * An editor's choice for one collection's list, as far as it differs from the
 * model: so that a column the model lists later still shows.
 */
export interface ListPreferences {
  /** The `listed` columns this editor hides. */
  hidden?: string[];
  /** The optional columns this editor shows. */
  added?: string[];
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
  const { hidden, added, sort } = value as Record<string, unknown>;
  const result: ListPreferences = {};
  if (isKeys(hidden)) result.hidden = hidden;
  if (isKeys(added)) result.added = added;
  if (isSort(sort)) result.sort = sort;
  return result;
}

function isKeys(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((key) => typeof key === "string");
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
 * The columns the list shows, in the model's order: the listed ones that the
 * editor did not hide, and the optional ones they added. A field that the model
 * no longer offers drops out of the choice; one that it lists later shows.
 */
export function shownColumns(preferences: ListPreferences, listed: readonly string[], optional: readonly string[], titleField: string | null): string[] {
  const hidden = new Set(preferences.hidden ?? []);
  const added = new Set(preferences.added ?? []);
  return offeredColumns(listed, optional, titleField).filter((key) => (listed.includes(key) ? !hidden.has(key) : added.has(key)));
}

/** The choice after the editor shows or hides a column: only what differs from the model. */
export function withColumn(preferences: ListPreferences, listed: readonly string[], key: string, shown: boolean): ListPreferences {
  const change = (keys: readonly string[] | undefined, add: boolean): string[] | undefined => {
    const next = add ? [...new Set([...(keys ?? []), key])] : (keys ?? []).filter((one) => one !== key);
    return next.length > 0 ? next : undefined;
  };
  const { hidden, added, ...rest } = preferences;
  const next = listed.includes(key) ? { hidden: change(hidden, !shown), added } : { hidden, added: change(added, shown) };
  return { ...rest, ...(next.hidden ? { hidden: next.hidden } : {}), ...(next.added ? { added: next.added } : {}) };
}

/**
 * The editor's own order, if it can still be applied: by the title or by a
 * column the list shows, so that a header always says the order. Null means the
 * model's order, which is the order the server sends.
 */
export function chosenSort(preferences: ListPreferences, shown: readonly string[]): ListSort | null {
  const sort = preferences.sort;
  if (!sort) return null;
  return sort.field === TITLE_COLUMN || shown.includes(sort.field) ? sort : null;
}

/**
 * The order after a click on a column's header: ascending, descending, then
 * back to the model's order (for a collection in manual order, that order). The
 * model's order is stored as no choice, so that a change of the model reaches
 * the editor.
 */
export function nextSort(current: ListSort | null, modelSort: ListSort | null, field: string): ListSort | null {
  const now = current ?? modelSort;
  let next: ListSort | null;
  if (now?.field !== field) next = { field, direction: "asc" };
  else if (now.direction === "asc") next = { field, direction: "desc" };
  // Descending by the model's own order: the next click sorts the other way.
  else next = current ? null : { field, direction: "asc" };
  return next && modelSort && modelSort.field === next.field && modelSort.direction === next.direction ? null : next;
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
  if (kind === "boolean") return [{ value: "true", label: t("Yes") }, { value: "false", label: t("No") }];
  const present = new Set(entries.flatMap((entry) => filterValues(entry, key, field)));
  const inner = valueField(field);
  if (inner?.kind === "select") {
    return inner.options.filter((option) => present.has(String(option.value))).map((option) => ({ value: String(option.value), label: option.label }));
  }
  const values = [...present].sort(byName);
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
