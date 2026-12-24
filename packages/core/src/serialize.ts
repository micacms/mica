/**
 * Entry payload → repository files.
 *
 * Two rules carry the whole format:
 *
 *   1. Structured fields go to JSON, in *model order* rather than in whatever
 *      order the payload happens to have. Serialising the same content twice
 *      produces byte-identical output, so a Git diff shows editorial change
 *      and nothing else. One exception: a repeater row with rich text and no
 *      key gets a new key each time, until the key is stored.
 *   2. A rich-text field goes to its own `.mdoc` sidecar and is *absent* from
 *      the JSON. There is no pointer to reconcile: the model already says which
 *      fields are rich text, and `documentName` says where each one lives. A
 *      missing sidecar means the field is empty. In a repeater, the row's key
 *      names the file (`row-key.ts`), so a reorder renames nothing.
 *
 * A key that the model does not declare stays in the file, after the declared
 * ones (#217): the model and the content can arrive in different commits, and
 * a save must not delete content that a newer model reads.
 */

import { documentName, type PathSegment } from "./layout.js";
import { needsRowKey, ROW_KEY, rowKeys } from "./row-key.js";
import type { AnyField, FieldMap } from "./types.js";
import { BLOCK_KEY, isRecord, rowFields } from "./walk.js";

export interface SerializedEntry {
  /** Contents of `index.json`. */
  data: string;
  /** Rich-text sidecars, keyed by file name relative to the entry. */
  documents: Record<string, string>;
}

/** `stored`: the entry's `index.json` as it is now, whose undeclared keys stay. */
export function serializeEntry(
  fields: FieldMap,
  data: Record<string, unknown>,
  stored: Record<string, unknown> = {},
): SerializedEntry {
  const documents: Record<string, string> = {};
  const structured = project(fields, data, [], documents, stored);

  return { data: `${JSON.stringify(structured, null, 2)}\n`, documents };
}

/**
 * Rebuilds a payload in model order, lifting rich text out into `documents`,
 * then adds the keys of `stored` that the model does not declare, in their
 * stored order.
 */
function project(
  fields: FieldMap,
  data: Record<string, unknown>,
  path: readonly PathSegment[],
  documents: Record<string, string>,
  stored: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  for (const [key, field] of Object.entries(fields)) {
    const here = [...path, key];
    const value = data[key];

    if (field.kind === "richText") {
      const text = asDocument(value);
      if (text !== null) documents[documentName(here)] = text;
      continue;
    }

    result[key] = projectValue(field, value, here, documents, stored[key]);
  }

  for (const [key, value] of Object.entries(stored)) {
    if (!(key in fields) && key !== ROW_KEY) result[key] = value;
  }

  return result;
}

function projectValue(
  field: AnyField,
  value: unknown,
  path: readonly PathSegment[],
  documents: Record<string, string>,
  stored: unknown,
): unknown {
  if (field.kind === "object") {
    return project(field.fields, asRecord(value), path, documents, asRecord(stored));
  }

  if (field.kind === "repeater") {
    const rows = Array.isArray(value) ? value : [];
    // A row without a key has no identity across a reorder: its undeclared keys are not kept.
    if (!needsRowKey(field.fields)) return rows.map((row) => project(field.fields, asRecord(row), path, documents, {}));
    const keys = rowKeys(rows);
    const storedRows = Array.isArray(stored) ? stored.map(asRecord) : [];
    return rows.map((row, index) => ({
      [ROW_KEY]: keys[index],
      ...project(
        field.fields,
        asRecord(row),
        [...path, keys[index]!],
        documents,
        storedRows.find((candidate) => candidate[ROW_KEY] === keys[index]) ?? {},
      ),
    }));
  }

  if (field.kind === "blocks") {
    const items = Array.isArray(value) ? value : [];
    const keys = rowKeys(items);
    const storedItems = Array.isArray(stored) ? stored.map(asRecord) : [];
    return items.map((item, index) => {
      const row = asRecord(item);
      const key = keys[index]!;
      const before = storedItems.find((candidate) => candidate[ROW_KEY] === key && candidate[BLOCK_KEY] === row[BLOCK_KEY]);
      const inner = rowFields(field, row);
      // A block that the field does not permit: the item stays as it is in the file.
      if (!inner) return { [ROW_KEY]: key, ...(before ?? row) };
      const { [BLOCK_KEY]: name, ...rest } = before ?? row;
      return { [ROW_KEY]: key, [BLOCK_KEY]: name, ...project(inner, row, [...path, key], documents, before ? rest : {}) };
    });
  }

  if (field.kind === "media") {
    const one = (item: unknown): unknown => {
      const record = asRecord(item);
      const keys = "provider" in record ? PROVIDER_MEDIA_KEYS : typeof record["path"] === "string" ? FILE_MEDIA_KEYS : null;
      if (!keys) return item;
      const out: Record<string, unknown> = {};
      for (const key of keys) {
        const part = record[key];
        // A field that asks for alt text always writes the key; another field keeps an alt text that it has.
        if (key === "alt") {
          if (field.alt || (typeof part === "string" && part !== "")) out[key] = part ?? null;
        } else if (key === "properties") {
          if (isRecord(part) && Object.keys(part).length > 0) out[key] = part;
        } else if (part !== undefined) {
          out[key] = part;
        }
      }
      return out;
    };
    return Array.isArray(value) ? value.map(one) : value == null ? null : one(value);
  }

  // Everything else is already JSON: the DSL admits no value that is not.
  return value ?? null;
}

/** The keys of a media value in the order of the file, so that the same value always gives the same bytes. */
const FILE_MEDIA_KEYS = ["path", "alt", "properties"];
const PROVIDER_MEDIA_KEYS = ["provider", "id", "alt", "url", "type", "width", "height", "properties"];

/** The values of a field map in model order, as `index.json` has them, for a tag in rich text. Rich text goes to `documents`. */
export const projectFields = (fields: FieldMap, values: Record<string, unknown>, documents: Record<string, string>, stored: Record<string, unknown>): Record<string, unknown> =>
  project(fields, values, [], documents, stored);

/** Markdoc body for a rich-text value, or null when there is nothing to write. */
function asDocument(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (text === "") return null;
  // A trailing newline makes the file a well-formed text file and keeps Git
  // from reporting "\ No newline at end of file" on every rich-text edit.
  return `${text}\n`;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
