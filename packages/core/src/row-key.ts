/**
 * Stable keys for repeater rows (#220).
 *
 * A row whose fields hold rich text keeps its Markdoc in sidecar files beside
 * the entry. The file names carry the row's key, not its position —
 * `sections.k3f9a2.body.mdoc` — so that a reorder changes only the JSON. The key
 * is stored in the row as `_key`, a name that no field can have: field keys are
 * lowerCamelCase. Rows without rich text need no key and get none. An item of a
 * `blocks()` field always has one, so that a moved block is the same block.
 */

import { documentPath } from "./layout.js";
import type { FieldMap, RichTextField } from "./types.js";
import { hasRows, isRecord, rowFields } from "./walk.js";

/** The row property that holds the key. */
export const ROW_KEY = "_key";

/** A letter, then letters and digits. */
const KEY_PATTERN = /^[a-z][a-z0-9]{3,15}$/;

export function isRowKey(value: unknown): value is string {
  return typeof value === "string" && KEY_PATTERN.test(value);
}

/** Whether the rows of a repeater with these fields need keys: rich text anywhere inside them. */
export function needsRowKey(fields: FieldMap): boolean {
  return Object.values(fields).some(
    (field) =>
      field.kind === "richText" ||
      ((field.kind === "object" || field.kind === "repeater") && needsRowKey(field.fields)),
  );
}

/** A new key that is not in `taken`. */
export function newRowKey(taken: ReadonlySet<string> = new Set()): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  for (;;) {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(6));
    const key = [...bytes].map((byte, index) => alphabet[byte % (index === 0 ? 26 : 36)]).join("");
    if (!taken.has(key)) return key;
  }
}

/** The key of each row: its own when it is valid and not used by an earlier row, else a new one. */
export function rowKeys(rows: readonly unknown[]): string[] {
  const taken = new Set<string>();
  return rows.map((row) => {
    const own = isRecord(row) ? row[ROW_KEY] : undefined;
    const key = isRowKey(own) && !taken.has(own) ? own : newRowKey(new Set([...taken, ...ownKeys(rows)]));
    taken.add(key);
    return key;
  });
}

/** The rich-text field that reads a sidecar: its path leads through existing rows, by their keys. Null without one. */
export function documentField(fields: FieldMap, stored: Record<string, unknown>, name: string): RichTextField | null {
  return fieldOf(fields, stored, documentPath(name));
}

function fieldOf(fields: FieldMap, data: Record<string, unknown>, path: readonly string[]): RichTextField | null {
  const [head = "", ...rest] = path;
  const field = fields[head];
  if (!field) return null;
  if (rest.length === 0) return field.kind === "richText" ? field : null;
  const value = data[head];
  if (field.kind === "object") return isRecord(value) ? fieldOf(field.fields, value, rest) : null;
  if (!hasRows(field) || !Array.isArray(value)) return null;
  const [row, ...tail] = rest;
  // A row with a key that is not valid gets a new one, so its file is not read.
  const record = isRowKey(row) ? value.find((item) => isRecord(item) && item[ROW_KEY] === row) : undefined;
  const inner = rowFields(field, record);
  return inner !== null && isRecord(record) ? fieldOf(inner, record, tail) : null;
}

function ownKeys(rows: readonly unknown[]): string[] {
  return rows.flatMap((row) => (isRecord(row) && isRowKey(row[ROW_KEY]) ? [row[ROW_KEY]] : []));
}
