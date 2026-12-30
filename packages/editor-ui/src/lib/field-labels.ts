/** The label of a field at a dotted path, as the form shows it: `seo.title` → "Title". */

import { BLOCK_KEY, hasRows, innerFields, isLocalizedObject, isRecord, readTextBlocks, rowFields, type AnyField, type FieldMap } from "@micacms/core/internal";

import { humanise } from "@/composables/useField";
import { rowLabel } from "@/lib/row-label";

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
 * What is around the field at a path, by label: the innermost block, also in a rich text, and the innermost group, row
 * or block. `parts.0.title` → "Quote" for both, `intro.title` → no block and "Introduction". Null: nothing is around it.
 */
export function placeAround(fields: FieldMap, values: Record<string, unknown>, path: string): { block: string | null; group: string | null } {
  const parts = path.split(".");
  const around: { block: string | null; group: string | null } = { block: null, group: null };
  let map: FieldMap | null = fields;
  let value: unknown = values;
  while (map && parts.length > 0) {
    const key = parts.shift()!;
    const field: AnyField | undefined = map[key];
    value = isRecord(value) ? value[key] : undefined;
    map = null;
    if (!field || parts.length === 0) continue;
    if (field.kind === "object") {
      map = field.fields;
      around.group = field.label ?? humanise(key);
    } else if (hasRows(field)) {
      const index = Number(parts.shift());
      const row: unknown = Array.isArray(value) ? value[index] : undefined;
      map = rowFields(field, row);
      if (map && isRecord(row)) {
        if (field.kind === "blocks") around.block = labelOf(field.definitions, String(row[BLOCK_KEY]));
        around.group = field.kind === "blocks" ? around.block : rowLabel(field, row, index);
      }
      value = row;
    } else if (field.kind === "richText" && typeof value === "string") {
      const block: { name: string; fields: FieldMap; values: Record<string, unknown> } | undefined = readTextBlocks(field, value).blocks[Number(parts.shift())];
      value = block?.values;
      map = block?.fields ?? null;
      if (block) around.group = around.block = labelOf(field.definitions, block.name);
    }
  }
  return around;
}

const labelOf = (definitions: Record<string, { label?: string }> | undefined, name: string): string => definitions?.[name]?.label ?? humanise(name);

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
