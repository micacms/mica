/** The label of a field at a dotted path, as the form shows it: `seo.title` → "Title". */

import { innerFields, type AnyField, type FieldMap } from "@micacms/core/internal";

import { humanise } from "@/composables/useField";

/** Null for a path that the model does not have. A row's index (`facts.2.label`) is skipped. */
export function fieldLabel(fields: FieldMap, path: string): string | null {
  const field = fieldAt(fields, path);
  const name = path.split(".").filter((part) => !/^\d+$/.test(part)).at(-1);
  return field && name ? (field.label ?? humanise(name)) : null;
}

/**
 * The field at a dotted path, or null. A row's index is skipped. A path does not name the block of an item: with the
 * same key in two blocks, the first one counts.
 */
function fieldAt(fields: FieldMap, path: string): AnyField | null {
  let maps = [fields];
  let found: AnyField[] = [];
  for (const part of path.split(".")) {
    if (/^\d+$/.test(part)) continue;
    found = maps.flatMap((map) => map[part] ?? []);
    maps = found.flatMap(innerFields);
  }
  return found[0] ?? null;
}

/** Every field path of a model, nested ones too, as a template reads them: `venue.name`, and `facts.label` for a row's or a block's field. Not the ID: it is an address, and templates read it for links and lists. */
export function fieldPaths(fields: FieldMap, prefix = ""): string[] {
  const paths = Object.entries(fields).flatMap(([key, field]) => {
    if (field.kind === "id") return [];
    const path = prefix ? `${prefix}.${key}` : key;
    return [path, ...innerFields(field).flatMap((inner) => fieldPaths(inner, path))];
  });
  // Two blocks can have the same key.
  return [...new Set(paths)];
}
