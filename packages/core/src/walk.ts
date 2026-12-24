/**
 * The one traversal of a document's values: every field of a field map with its
 * value, through objects, repeater rows and blocks. Links, media paths, rich text and
 * `mica check` read a document with it, so they agree on what is nested where. A rich
 * text is one value here: `readTextBlocks` reads the blocks in it.
 */

import type { AnyField, BlocksField, FieldMap, RepeaterField } from "./types.js";
import type { PathSegment } from "./layout.js";

/** The property of an item of a `blocks()` field that names its block. As `_key`, a name that no field can have. */
export const BLOCK_KEY = "_block";

/** The field maps inside a field: of an object, of a repeater's rows, or of each permitted block, also in rich text. */
export function innerFields(field: AnyField): FieldMap[] {
  if (field.kind === "object" || field.kind === "repeater") return [field.fields];
  if (field.kind === "blocks" || field.kind === "richText") return Object.values(field.definitions ?? {}).map((block) => block.fields);
  return [];
}

/** Whether a field holds a list of rows with fields. */
export const hasRows = (field: AnyField): field is RepeaterField | BlocksField => field.kind === "repeater" || field.kind === "blocks";

/** The fields of one row; null for an item whose block the field does not permit. Mica keeps such an item as it is. */
export function rowFields(field: RepeaterField | BlocksField, row: unknown): FieldMap | null {
  if (field.kind === "repeater") return field.fields;
  const name = isRecord(row) ? row[BLOCK_KEY] : undefined;
  return typeof name === "string" && Object.hasOwn(field.definitions ?? {}, name) ? field.definitions![name]!.fields : null;
}

/** Calls `visit` for every field with its value, also an absent one; a container before its fields. `path` has a row's index. */
export function walkFields(
  fields: FieldMap,
  data: Record<string, unknown>,
  visit: (field: AnyField, value: unknown, path: PathSegment[]) => void,
  at: PathSegment[] = [],
): void {
  for (const [key, field] of Object.entries(fields)) {
    const value = data[key];
    const path = [...at, key];
    visit(field, value, path);
    if (field.kind === "object" && isRecord(value)) walkFields(field.fields, value, visit, path);
    if (hasRows(field) && Array.isArray(value)) {
      value.forEach((row, index) => {
        const inner = rowFields(field, row);
        if (inner && isRecord(row)) walkFields(inner, row, visit, [...path, index]);
      });
    }
  }
}

/**
 * A copy of `data` where `map` gives the value of every field that is not an
 * object or a list of rows, nested fields included. A key stays absent when `map`
 * gives back its absent value; keys that the model does not have stay as they are.
 */
export function mapFields(
  fields: FieldMap,
  data: Record<string, unknown>,
  map: (field: AnyField, value: unknown, path: PathSegment[]) => unknown,
  at: PathSegment[] = [],
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...data };
  for (const [key, field] of Object.entries(fields)) {
    const value = data[key];
    const path = [...at, key];
    if (field.kind === "object") {
      if (isRecord(value)) result[key] = mapFields(field.fields, value, map, path);
    } else if (hasRows(field)) {
      if (Array.isArray(value)) {
        result[key] = value.map((row, index) => {
          const inner = rowFields(field, row);
          return inner && isRecord(row) ? mapFields(inner, row, map, [...path, index]) : row;
        });
      }
    } else {
      const next = map(field, value, path);
      if (next !== value || key in data) result[key] = next;
    }
  }
  return result;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
