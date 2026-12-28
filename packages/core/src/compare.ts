/**
 * What changed between two versions of a document, value by value and in the order of the model. Each editor puts the
 * values into words itself.
 */

import { humanise } from "./locale.js";
import { ROW_KEY } from "./row-key.js";
import type { AnyField, BlocksField, FieldMap, RepeaterField } from "./types.js";
import { BLOCK_KEY, isRecord, rowFields } from "./walk.js";

type Data = Record<string, unknown>;

/**
 * - `value`: the value of one field.
 * - `blocks`: the items of a list of blocks, because one is new or gone.
 * - `order`: the same items in another order.
 * - `item`: a block whose fields the model does not have.
 */
export type DocumentChangeKind = "value" | "blocks" | "order" | "item";

export interface DocumentChange {
  kind: DocumentChangeKind;
  /** The path of the value, which no other change has. */
  path: string;
  /** The labels on the way to the value, such as `["Opening hours", "2", "Day"]`. */
  label: string[];
  field: AnyField;
  before: unknown;
  after: unknown;
}

/** The name of a row or a block, for the labels. `index` is its place in the list. */
export type NameOfRow = (field: RepeaterField | BlocksField, row: Data, index: number) => string;

/** The changes. A version that is null does not exist: each value of the other one is then a change. */
export function compareDocuments(fields: FieldMap, before: Data | null, after: Data | null, nameOf: NameOfRow): DocumentChange[] {
  return compareFields(fields, before ?? {}, after ?? {}, [], [], nameOf);
}

function compareFields(fields: FieldMap, before: Data, after: Data, path: string[], label: string[], nameOf: NameOfRow): DocumentChange[] {
  return Object.entries(fields).flatMap(([key, field]) => {
    if (field.hidden) return [];
    const [a, b] = [before[key], after[key]];
    const [at, named] = [[...path, key], [...label, field.label ?? humanise(key)]];
    if (field.kind === "object") return compareFields(field.fields, asRecord(a), asRecord(b), at, named, nameOf);
    if (field.kind === "repeater") return compareRows(field, asList(a), asList(b), at, named, nameOf);
    if (field.kind === "blocks") return compareBlocks(field, asList(a), asList(b), at, named, nameOf);
    return isSame(a, b) ? [] : [{ kind: "value", path: at.join("."), label: named, field, before: a, after: b }];
  });
}

/**
 * Rows have no key, so they are compared by their place. The same rows at the start and at the end do not count: a row
 * that is new or gone in the middle does not make a change of each row after it.
 */
function compareRows(field: RepeaterField, before: unknown[], after: unknown[], path: string[], label: string[], nameOf: NameOfRow): DocumentChange[] {
  const shorter = Math.min(before.length, after.length);
  let start = 0;
  while (start < shorter && isSame(before[start], after[start])) start++;
  let end = 0;
  while (end < shorter - start && isSame(before.at(-1 - end), after.at(-1 - end))) end++;

  const changes: DocumentChange[] = [];
  const [oldRows, newRows] = [before.slice(0, before.length - end), after.slice(0, after.length - end)];
  for (let index = start; index < Math.max(oldRows.length, newRows.length); index++) {
    const name = nameOf(field, asRecord(newRows[index] ?? oldRows[index]), index);
    changes.push(...compareFields(field.fields, asRecord(oldRows[index]), asRecord(newRows[index]), [...path, `${index}`], [...label, name], nameOf));
  }
  return changes;
}

/**
 * Blocks compared by their key and their name: a moved block is the same block, and another block with the key of an
 * old one is not. The list itself is a change when a block is added, removed or moved.
 */
function compareBlocks(field: BlocksField, before: unknown[], after: unknown[], path: string[], label: string[], nameOf: NameOfRow): DocumentChange[] {
  const olds = blocksById(before, after);
  const news = blocksById(after, before);
  const changes: DocumentChange[] = [];
  if ([...olds.keys()].join("\n") !== [...news.keys()].join("\n")) {
    const isMoved = olds.size === news.size && [...olds.keys()].every((id) => news.has(id));
    changes.push({ kind: isMoved ? "order" : "blocks", path: path.join("."), label, field, before, after });
  }

  for (const id of new Set([...news.keys(), ...olds.keys()])) {
    const [a, b] = [olds.get(id), news.get(id)];
    const row = asRecord(b ?? a);
    const at = [...path, id];
    const named = [...label, nameOf(field, row, (b === undefined ? before : after).indexOf(b ?? a))];
    const fields = rowFields(field, row);
    if (fields) changes.push(...compareFields(fields, asRecord(a), asRecord(b), at, named, nameOf));
    else if (a !== undefined && b !== undefined && !isSame(a, b)) changes.push({ kind: "item", path: at.join("."), label: named, field, before: a, after: b });
  }
  return changes;
}

/**
 * The items by an ID that a move does not change: the key and the block. An item without a key
 * has the key of the same block at its place in the other list, because the first save gives the keys. Else, or with the
 * key of another item, it has its place.
 */
function blocksById(items: unknown[], others: unknown[]): Map<string, unknown> {
  const result = new Map<string, unknown>();
  for (const [index, item] of items.entries()) {
    const { [ROW_KEY]: own, [BLOCK_KEY]: name } = asRecord(item);
    const other = asRecord(others[index]);
    const key = own ?? (other[BLOCK_KEY] === name ? other[ROW_KEY] : undefined);
    const id = `${String(key)} ${String(name)}`;
    result.set(typeof key === "string" && !result.has(id) ? id : `${index} ${String(name)}`, item);
  }
  return result;
}

const asRecord = (value: unknown): Data => (isRecord(value) ? value : {});
const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const isSame = (a: unknown, b: unknown): boolean => canonicalJson(a) === canonicalJson(b);

/** JSON with sorted keys, so that an object that was built again is the same. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(value ?? null, (_key, entry: unknown) => {
    return isRecord(entry) ? Object.fromEntries(Object.entries(entry).sort(([a], [b]) => (a < b ? -1 : 1))) : entry;
  });
}
