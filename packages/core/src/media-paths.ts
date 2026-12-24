/** The paths of media values: on disk from the entry's folder, everywhere else from the content root. */

import type { FieldMap } from "./types.js";
import { isRecord, mapFields } from "./walk.js";

/**
 * Applies `mapOne` to every media path in a payload, nested fields included.
 * A value keeps its other keys, and a file at a provider has no path.
 *
 * The two directions below have to agree about *which* values are media, so
 * they share one traversal rather than each keeping their own copy of the rules.
 */
export function mapMedia(
  fields: FieldMap,
  data: Record<string, unknown>,
  mapOne: (value: unknown) => unknown,
): Record<string, unknown> {
  const item = (one: unknown): unknown =>
    isRecord(one) && typeof one["path"] === "string" ? { ...one, path: mapOne(one["path"]) } : one;
  return mapFields(fields, data, (field, value) =>
    field.kind !== "media" ? value : Array.isArray(value) ? value.map(item) : item(value),
  );
}

/**
 * Rewrites media references to paths relative to the content root.
 *
 * On disk a reference is written the way a person reading the entry would
 * write it: `media/exterior.jpg` for a file colocated with the entry, or
 * `/shared/logo.svg` for one the whole site uses. Both are ambiguous once the
 * entry is out of its directory, so the root-relative form is what leaves here.
 */
export function resolveMedia(
  fields: FieldMap,
  data: Record<string, unknown>,
  base: string,
): Record<string, unknown> {
  return mapMedia(fields, data, (value) =>
    typeof value === "string" && value !== ""
      ? value.startsWith("/")
        ? value.slice(1)
        : `${base}/${value}`
      : value,
  );
}

/**
 * The inverse of `resolveMedia`: root-relative back to the on-disk form.
 *
 * Every save has to do this, or the root-relative path the editor was handed
 * is written back verbatim and the entry's own directory ends up named twice
 * — once by the stored path and once by `resolveMedia` on the next read. That
 * compounds with each save, and the reference stops resolving immediately.
 *
 * A file inside the entry's directory goes back to the colocated form; one
 * anywhere else keeps the leading slash that says "from the content root".
 */
export function relativizeMedia(
  fields: FieldMap,
  data: Record<string, unknown>,
  base: string,
): Record<string, unknown> {
  const prefix = `${base}/`;

  return mapMedia(fields, data, (value) =>
    typeof value === "string" && value !== ""
      ? value.startsWith(prefix)
        ? value.slice(prefix.length)
        : `/${value}`
      : value,
  );
}
