/**
 * The entries of a collection as its list shows them (docs/adr/0045-lists-above-the-scale-target.md):
 * the title, the listed fields (the optional columns too) and the fields of the
 * page's address, not the whole entry. The editor sorts and filters by them. Search looks at every value on the server.
 */

import {
  entryTitle,
  listedFields,
  missingTranslations,
  optionalListedFields,
  pagePlaceholders,
  siteLocales,
  type Collection,
  type ContentEntry,
  type Site,
} from "@micacms/core/internal";

import type { EntrySummary } from "../routes/responses.js";

/** Builds the list items of one collection. */
export function entrySummaries(site: Site, def: Collection): (entry: ContentEntry) => EntrySummary {
  const shown = new Set([...listedFields(def), ...optionalListedFields(def), ...(def.url ? pagePlaceholders(def.url) : [])]);
  const locales = siteLocales(site);
  const others = locales ? locales.locales.filter((locale) => locale !== locales.defaultLocale) : [];

  return (entry) => {
    const data = Object.fromEntries(Object.entries(entry.data).filter(([key]) => shown.has(key)));
    const missing = others
      .map((locale) => ({ locale, count: missingTranslations(site, def.fields, entry.data, locale) }))
      .filter((item) => item.count > 0);
    return {
      id: entry.id,
      position: entry.position,
      title: entryTitle(def, entry.data),
      data,
      ...(missing.length > 0 ? { missing } : {}),
    };
  };
}

/** Whether an entry has `term` in its title, its ID or one of its values. Field names do not count: "title" must not match every entry. */
export function entryMatches(def: Collection, entry: ContentEntry, term: string): boolean {
  const wanted = term.trim().toLowerCase();
  if (!wanted) return true;
  return (
    entryTitle(def, entry.data).toLowerCase().includes(wanted) ||
    entry.id.includes(wanted) ||
    searchableText(entry.data).includes(wanted)
  );
}

function searchableText(value: unknown): string {
  if (typeof value === "string") return value.toLowerCase();
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(searchableText).join(" ");
  if (value !== null && typeof value === "object") return Object.values(value).map(searchableText).join(" ");
  return "";
}
