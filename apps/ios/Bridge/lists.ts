/** The entries of a collection, their titles, and their order. */
import {
  collectionIds, compareEntries, entryTitle, type FieldMap, humanise, isRecord, ORDER_FILE, readReferenceIndex, resolveTitleField,
} from "@micacms/core/internal";

import { byName } from "@/lib/language";
import { filterChoices, filterEntries, filterKind } from "@/lib/list-view";

import { readable, source } from "./files";
import { firstField, site, targetsOf } from "./site";
import { firstImage, list, pointOf, preview, type Titles } from "./words";

/** The entries of a collection as the editor lists them: the title, and the values of the `listed` fields. `filters` has what the editor can filter by. */
export async function entries(name: string) {
  const def = site.collections[name]!;
  const { entries, unreadable } = await readable(def);
  const titles = await titlesFor(def.fields);
  const title = resolveTitleField(def);
  const offered = Object.entries(def.fields).filter(([key, field]) => key !== title && field.listed && !field.hidden);
  const shown = offered.filter(([, field]) => field.listed === true);
  const place = firstField(def.fields, (field) => field.kind === "location");
  const all = entries.sort(compareEntries(def)).map((entry) => ({ ...entry, title: entryTitle(def, entry.data) }));
  return {
    entries: all.map((entry) => ({
      id: entry.id,
      title: entry.title,
      summary: shown.map(([key, field]) => preview(field, entry.data[key], titles)).filter(Boolean).join(" · "),
      thumbnail: firstImage(entry.data),
      at: place && pointOf(place.reduce<unknown>((value, key) => (isRecord(value) ? value[key] : undefined), entry.data)),
    })),
    unreadable: unreadable.map((entry) => entry.id),
    filters: offered.flatMap(([key, field]) => {
      const kind = filterKind(field);
      if (!kind) return [];
      let choices = filterChoices(all, key, field);
      if (field.kind === "relation") choices = choices.map(({ value }) => ({ value, label: titles.get(field.collection)?.get(value) ?? value })).sort((a, b) => byName(a.label, b.label));
      return [{ key, label: field.label ?? humanise(key), choices }];
    }),
  };
}

/** The IDs of the entries that have each of these values. */
export async function matching(name: string, filters: Record<string, string>) {
  const def = site.collections[name]!;
  const { entries } = await readable(def);
  return filterEntries(entries.map((entry) => ({ ...entry, title: "" })), filters, def.fields).map(({ id }) => id);
}

/**
 * The values that the other entries of a collection have most in a field, the most frequent one first. `id` is the path of
 * the field in the document, and a number in it stands for each row. One use says nothing yet.
 */
export async function often(name: string, id: string, own: string | null) {
  const def = site.collections[name];
  if (!def) return [];
  const keys = id.split("."), counts = new Map<string, number>();
  const read = (value: unknown, at: number): unknown[] => {
    if (at === keys.length) return list(value);
    if (Array.isArray(value)) return /^\d+$/.test(keys[at]!) ? value.flatMap((row) => read(row, at + 1)) : [];
    return isRecord(value) ? read(value[keys[at]!], at + 1) : [];
  };
  for (const entry of (await readable(def)).entries) {
    // An entry counts once, also when several of its rows have the value.
    if (entry.id !== own) for (const value of new Set(read(entry.data, 0))) if (typeof value === "string" && value) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts].filter(([, count]) => count > 1).sort((a, b) => b[1] - a[1]).map(([value]) => value);
}

/** The titles that this engine has: the engine with the open documents gets them from the other one. */
export const known: Titles = new Map();

export const know = (titles: Record<string, Array<{ value: string; label: string }>>) => {
  for (const [name, all] of Object.entries(titles)) known.set(name, new Map(all.map(({ value, label }) => [value, label])));
};

/** The titles of what the relations in these fields can point to. */
export async function titlesFor(fields: FieldMap): Promise<Titles> {
  for (const name of targetsOf(fields)) if (!known.has(name)) await choices(name);
  return known;
}

/** What a relation to this collection can point to. */
export async function choices(name: string) {
  const def = site.collections[name];
  if (!known.has(name)) {
    known.set(name, new Map(def
      ? (await readable(def)).entries.map(({ id, data }) => [id, entryTitle(def, data)])
      : ((await readReferenceIndex(source, name)) ?? []).map(({ id, title }) => [id, title])));
  }
  return [...known.get(name)!].map(([value, label]) => ({ value, label }));
}

/** The order file of a collection, with these entries first. */
export async function order(name: string, ids: string[]) {
  const all = await collectionIds(source, name);
  return { path: `${name}/${ORDER_FILE}`, text: `${JSON.stringify([...ids, ...all.filter((id) => !ids.includes(id))], null, 2)}\n` };
}
