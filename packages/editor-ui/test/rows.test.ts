/** The rows of a list field in the form (`useRows`): which are open, and their keys. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { nextTick, ref } from "vue";

import { useRows, type Row } from "../src/composables/useRows.js";

// `announce` waits with the timer of the window.
Object.assign(globalThis, { window: { setTimeout: () => 0 } });

function form(start: Row[], options: { keyed?: boolean; startOpen?: boolean } = {}) {
  const rows = ref<Row[]>(start);
  let focused = 0;
  const list = useRows({
    path: () => "parts",
    rows: () => rows.value,
    emit: (next) => (rows.value = next),
    label: (_row, index) => `Item ${index + 1}`,
    locked: () => false,
    keyed: () => options.keyed ?? true,
    startOpen: options.startOpen ?? false,
    addButton: () => ({ focus: () => focused++ }) as unknown as HTMLElement,
  });
  return { rows, list, open: () => rows.value.map((row) => list.isOpen(row)), focused: () => focused };
}

describe("the rows of a list field", () => {
  it("opens a new row, and gives a copy its own key and its own values", () => {
    const { rows, list, open } = form([{ _key: "kone", tags: ["a"] }]);
    list.add({ tags: [] });
    assert.deepEqual(open(), [false, true]);
    list.duplicate(0);
    assert.equal(rows.value.length, 3);
    assert.equal(new Set(rows.value.map((row) => row["_key"])).size, 3);
    (rows.value[1]!["tags"] as string[]).push("b");
    assert.deepEqual(rows.value[0]!["tags"], ["a"]);
  });

  it("keeps a row open, with the same id, when a save gives it a key", async () => {
    const { rows, list, open } = form([{ name: "a" }, { name: "b" }]);
    list.setOpen(rows.value[1]!, true);
    list.update(1, { name: "c" });
    await nextTick();
    const ids = rows.value.map(list.rowId);
    rows.value = rows.value.map((row, index) => ({ ...row, _key: `k${index}` }));
    await nextTick();
    assert.deepEqual(rows.value.map(list.rowId), ids);
    assert.deepEqual(open(), [false, true]);
    // The id moves with the row.
    rows.value = [...rows.value].reverse();
    await nextTick();
    assert.deepEqual(rows.value.map(list.rowId), [...ids].reverse());
    assert.deepEqual(open(), [true, false]);
  });

  it("keeps the ids of rows without a key when a save gives new objects", async () => {
    const { rows, list } = form([{ name: "a" }, { name: "b" }], { keyed: false, startOpen: true });
    const ids = rows.value.map(list.rowId);
    rows.value = rows.value.map((row) => ({ ...row }));
    await nextTick();
    assert.deepEqual(rows.value.map(list.rowId), ids);
    rows.value = [rows.value[1]!, rows.value[0]!];
    await nextTick();
    assert.deepEqual(rows.value.map(list.rowId), [...ids].reverse());
  });

  it("gives the focus to the add button when a row goes", async () => {
    const { rows, list, focused } = form([{ _key: "kone" }, { _key: "ktwo" }]);
    list.remove(0);
    await nextTick();
    assert.deepEqual(rows.value, [{ _key: "ktwo" }]);
    assert.equal(focused(), 1);
  });
});
