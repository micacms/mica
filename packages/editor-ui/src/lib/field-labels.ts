/** The label of a field at a dotted path, as the form shows it: `seo.title` → "Title". */

import { innerFields, isLocalizedObject, type AnyField, type FieldMap } from "@micacms/core/internal";

import { humanise } from "@/composables/useField";

/** Null for a path that the model does not have. A row's index (`facts.2.label`) is skipped. */
export function fieldLabel(fields: FieldMap, path: string): string | null {
  const field = fieldAt(fields, path);
  const name = path.split(".").filter((part) => !/^\d+$/.test(part)).at(-1);
  return field && name ? (field.label ?? humanise(name)) : null;
}

/** The label for a list of places: with the language of a localized field, "Title (DE)", and the path without a label. */
export function placeLabel(fields: FieldMap, path: string): string {
  const parent = path.slice(0, Math.max(path.lastIndexOf("."), 0));
  const field = parent ? fieldAt(fields, parent) : null;
  if (field && isLocalizedObject(field)) return `${fieldLabel(fields, parent) ?? parent} (${path.slice(parent.length + 1).toUpperCase()})`;
  return fieldLabel(fields, path) ?? path;
}

/**
 * The field at a dotted path, or null. A row's index is skipped. A path does not name the block of an item: with the
 * same key in two blocks, the first one counts.
 */
export function fieldAt(fields: FieldMap, path: string): AnyField | null {
  let maps = [fields];
  let found: AnyField[] = [];
  for (const part of path.split(".")) {
    if (/^\d+$/.test(part)) continue;
    found = maps.flatMap((map) => map[part] ?? []);
    maps = found.flatMap(innerFields);
  }
  return found[0] ?? null;
}

/** Every field path of a model, nested ones too, as a template reads them: `venue.name`, and `facts.label` for a row's or a block's field. */
export function fieldPaths(fields: FieldMap, prefix = ""): string[] {
  const paths = Object.entries(fields).flatMap(([key, field]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return [path, ...innerFields(field).flatMap((inner) => fieldPaths(inner, path))];
  });
  // Two blocks can have the same key.
  return [...new Set(paths)];
}
