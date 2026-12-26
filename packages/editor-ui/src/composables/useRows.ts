/**
 * The rows of a list field in the form: a repeater's rows and the items of a `blocks()` field. A row can fold, move,
 * be copied and be removed. The form keeps the values; each change gives the whole list.
 */

import { nextTick, ref, toRaw, watch } from "vue";

import { newRowKey, ROW_KEY } from "@micacms/core/internal";

import { useReorder } from "./useReorder";
import { announce } from "@/lib/announce";
import { t } from "@/lib/language";

export type Row = Record<string, unknown>;

export interface RowsOptions {
  path: () => string;
  rows: () => Row[];
  emit: (next: Row[]) => void;
  label: (row: Row, index: number) => string;
  locked: () => boolean;
  /** Whether a row carries a key that names its `.mdoc` files (#220): a new row gets one, and a copy gets a new one. */
  keyed: () => boolean;
  /** Whether a row is open before the editor folds or opens it. */
  startOpen: boolean;
  /** The button below the rows: it takes the focus when a row goes, because the row's own button goes too. */
  addButton: () => HTMLElement | null;
}

export function useRows(options: RowsOptions) {
  const { rows, emit } = options;

  /** The ids of the rows that are not as they started. */
  const toggled = ref(new Set<string>());

  /*
   * A row's id in this form: its key when it has one, else an id of the row object
   * that an edit passes on to the row's next object. Moving a row keeps its id, so
   * its inputs and its rich-text editor move with it. By the raw object: the rows
   * arrive as reactive proxies, and an edit emits a plain object.
   */
  const ids = new WeakMap<object, string>();
  /** The ids of the rows that got their key from a save, by that key. */
  const keptIds = new Map<string, string>();
  let lastId = 0;
  const keyOf = (row: Row): string | null => (typeof row[ROW_KEY] === "string" && row[ROW_KEY] !== "" ? row[ROW_KEY] : null);
  function rowId(row: Row): string {
    const key = keyOf(row);
    if (key !== null) return keptIds.get(key) ?? key;
    const raw = toRaw(row);
    let id = ids.get(raw);
    if (!id) {
      id = `row-${++lastId}`;
      ids.set(raw, id);
    }
    return id;
  }

  // A save gives a new object for each row, and a key to a row without one. The row keeps its id, so it stays open and
  // keeps the focus while the editor types.
  watch(rows, (next, before) => {
    if (next.length !== before.length) return;
    const known = new Set(before.map(keyOf));
    for (const [index, row] of next.entries()) {
      const old = before[index]!;
      if (keyOf(old) !== null) continue;
      const key = keyOf(row);
      if (key === null) {
        if (!ids.has(toRaw(row))) ids.set(toRaw(row), rowId(old));
      } else if (!known.has(key)) keptIds.set(key, rowId(old));
    }
  });

  /** A row as it is added: a new key first when the rows have keys. */
  function withKey(row: Row): Row {
    if (!options.keyed()) return row;
    const taken = new Set(rows().map((item) => item[ROW_KEY]).filter((key): key is string => typeof key === "string"));
    const { [ROW_KEY]: _old, ...rest } = row;
    return { [ROW_KEY]: newRowKey(taken), ...rest };
  }

  const isOpen = (row: Row): boolean => options.startOpen !== toggled.value.has(rowId(row));

  function setOpen(row: Row, open: boolean): void {
    if (isOpen(row) === open) return;
    const next = new Set(toggled.value);
    const id = rowId(row);
    if (!next.delete(id)) next.add(id);
    toggled.value = next;
  }

  /** Adds a row at the end, open. */
  function add(values: Row): void {
    const row = withKey(values);
    setOpen(row, true);
    emit([...rows(), row]);
  }

  function duplicate(index: number): void {
    const source = rows()[index];
    if (!source) return;
    const next = [...rows()];
    // A JSON copy: a row is plain data, and `structuredClone` refuses Vue's proxies.
    next.splice(index + 1, 0, withKey(JSON.parse(JSON.stringify(source)) as Row));
    const label = options.label(source, index);
    emit(next);
    announce(t('Copied "{name}".', { name: label }));
  }

  function remove(index: number): void {
    const row = rows()[index];
    if (!row) return;
    const label = options.label(row, index);
    emit(rows().filter((_, position) => position !== index));
    toggled.value = new Set([...toggled.value].filter((id) => id !== rowId(row)));
    announce(t('Removed "{name}".', { name: label }));
    // After the button is enabled again: the list can have been full.
    void nextTick(() => options.addButton()?.focus({ preventScroll: true }));
  }

  function update(index: number, value: Row): void {
    const row = rows()[index];
    if (row) ids.set(toRaw(value), rowId(row));
    emit(rows().map((item, position) => (position === index ? value : item)));
  }

  const reorder = useReorder<Row>({
    scope: () => `rows-${options.path()}`,
    items: rows,
    show: emit,
    // The form keeps the order: the next save writes it.
    commit: () => {},
    id: rowId,
    label: (row) => options.label(row, rows().indexOf(row)),
    disabled: options.locked,
  });

  return { rowId, isOpen, setOpen, add, duplicate, remove, update, reorder };
}
