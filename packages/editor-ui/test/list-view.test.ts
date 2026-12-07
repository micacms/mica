/** A list's columns, order and filters: the model's defaults and each editor's choice. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { boolean, date, relation, select, text, type FieldMap } from "@micacms/core/internal";

import {
  chosenSort,
  filterChoices,
  filterEntries,
  filtersOf,
  nextSort,
  readPreferences,
  shownColumns,
  sortEntries,
  TITLE_COLUMN,
  withColumn,
  type ListEntry,
} from "../src/lib/list-view.js";

const fields: FieldMap = {
  title: text(),
  grade: select({ options: [{ label: "T2", value: "t2" }, { label: "T3", value: "t3" }, { label: "T4", value: "t4" }] }),
  done: boolean(),
  region: relation({ collection: "regions" }),
  date: date(),
  peaks: relation({ collection: "peaks", multiple: true }),
};

const entry = (id: string, position: number, data: Record<string, unknown>): ListEntry => ({ id, position, title: String(data["title"] ?? id), data });

const entries = [
  entry("a", 0, { title: "Säntis", grade: "t3", done: true, region: "ai", date: "2024-06-01", peaks: ["saentis"] }),
  entry("b", 1, { title: "Altmann", grade: "t4", region: "ai", date: "2023-08-12", peaks: ["altmann", "saentis"] }),
  entry("c", 2, { title: "Pilatus", grade: "t2", done: false, region: "lu" }),
];

describe("preferences", () => {
  it("reads a stored choice, and nothing else", () => {
    assert.deepEqual(readPreferences('{"hidden":["grade"],"added":["date"],"sort":{"field":"date","direction":"desc"}}'), {
      hidden: ["grade"],
      added: ["date"],
      sort: { field: "date", direction: "desc" },
    });
    assert.deepEqual(readPreferences(null), {});
    assert.deepEqual(readPreferences("{oops"), {});
    assert.deepEqual(readPreferences('{"hidden":[1],"sort":{"field":"date","direction":"up"}}'), {});
  });

  it("shows the model's columns, without the hidden ones and with the added ones, in the model's order", () => {
    assert.deepEqual(shownColumns({}, ["title", "grade"], ["date"], "title"), ["grade"]);
    assert.deepEqual(shownColumns({ added: ["date", "gone"] }, ["title", "grade"], ["date"], "title"), ["grade", "date"]);
    assert.deepEqual(shownColumns({ hidden: ["grade"] }, ["title", "grade"], ["date"], "title"), []);
    // A column that the model lists later shows.
    assert.deepEqual(shownColumns({ hidden: ["grade"] }, ["title", "grade", "region"], [], "title"), ["region"]);
  });

  it("keeps only what differs from the model", () => {
    const listed = ["title", "grade"];
    assert.deepEqual(withColumn({}, listed, "grade", false), { hidden: ["grade"] });
    assert.deepEqual(withColumn({ hidden: ["grade"] }, listed, "grade", true), {});
    assert.deepEqual(withColumn({ sort: { field: "date", direction: "asc" } }, listed, "date", true), { sort: { field: "date", direction: "asc" }, added: ["date"] });
    assert.deepEqual(withColumn({ added: ["date"] }, listed, "date", false), {});
  });

  it("drops an order by a column that the list does not show", () => {
    assert.equal(chosenSort({ sort: { field: "gone", direction: "asc" } }, ["grade"]), null);
    assert.deepEqual(chosenSort({ sort: { field: TITLE_COLUMN, direction: "desc" } }, []), { field: TITLE_COLUMN, direction: "desc" });
  });
});

describe("sorting", () => {
  it("sorts by a column, then the other way, then in the model's order again", () => {
    const model = { field: "date", direction: "desc" } as const;
    assert.deepEqual(nextSort(null, model, "grade"), { field: "grade", direction: "asc" });
    assert.deepEqual(nextSort({ field: "grade", direction: "asc" }, model, "grade"), { field: "grade", direction: "desc" });
    assert.equal(nextSort({ field: "grade", direction: "desc" }, model, "grade"), null);
    // The model's own column: the other way, then the model's order.
    assert.deepEqual(nextSort(null, model, "date"), { field: "date", direction: "asc" });
    assert.equal(nextSort({ field: "date", direction: "asc" }, model, "date"), null);
    // A collection in manual order comes back to it on the third click.
    assert.deepEqual(nextSort(null, null, TITLE_COLUMN), { field: TITLE_COLUMN, direction: "asc" });
    assert.deepEqual(nextSort({ field: TITLE_COLUMN, direction: "asc" }, null, TITLE_COLUMN), { field: TITLE_COLUMN, direction: "desc" });
    assert.equal(nextSort({ field: TITLE_COLUMN, direction: "desc" }, null, TITLE_COLUMN), null);
  });

  it("sorts by the title, a value or a date, empty values last", () => {
    const ids = (sorted: ListEntry[]) => sorted.map((item) => item.id);
    assert.deepEqual(ids(sortEntries(entries, { field: TITLE_COLUMN, direction: "asc" }, fields)), ["b", "c", "a"]);
    assert.deepEqual(ids(sortEntries(entries, { field: "date", direction: "desc" }, fields)), ["a", "b", "c"]);
    assert.deepEqual(ids(sortEntries(entries, { field: "date", direction: "asc" }, fields)), ["b", "a", "c"]);
    assert.deepEqual(ids(sortEntries(entries, null, fields)), ["a", "b", "c"]);
  });
});

describe("filters", () => {
  it("offers the options, yes and no, the related entries and the years that the entries have", () => {
    assert.deepEqual(filterChoices(entries, "grade", fields["grade"]), [
      { value: "t2", label: "T2" },
      { value: "t3", label: "T3" },
      { value: "t4", label: "T4" },
    ]);
    assert.deepEqual(filterChoices(entries, "done", fields["done"]).map((choice) => choice.value), ["true", "false"]);
    assert.deepEqual(filterChoices(entries, "peaks", fields["peaks"]).map((choice) => choice.value), ["altmann", "saentis"]);
    assert.deepEqual(filterChoices(entries, "date", fields["date"]).map((choice) => choice.value), ["2024", "2023"]);
    assert.deepEqual(filterChoices(entries, "title", fields["title"]), []);
  });

  it("keeps the entries that have every filter's value", () => {
    const ids = (filters: Record<string, string>) => filterEntries(entries, filters, fields).map((item) => item.id);
    assert.deepEqual(ids({ region: "ai" }), ["a", "b"]);
    assert.deepEqual(ids({ region: "ai", grade: "t4" }), ["b"]);
    assert.deepEqual(ids({ peaks: "saentis" }), ["a", "b"]);
    // An entry without the value is "No".
    assert.deepEqual(ids({ done: "false" }), ["b", "c"]);
    assert.deepEqual(ids({ date: "2023" }), ["b"]);
    // A filter by a field the list does not filter by changes nothing.
    assert.deepEqual(ids({ title: "Säntis", grade: "" }), ["a", "b", "c"]);
  });

  it("reads the filters from the address", () => {
    assert.deepEqual(filtersOf({ "filter.region": "ai", "filter.grade": "", q: "x", page: "2" }), { region: "ai" });
  });
});
