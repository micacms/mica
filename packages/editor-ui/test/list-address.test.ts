/** A list's search, page and filters are in the address, but are not a new view. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { withoutListState } from "../src/lib/list-address.js";

describe("withoutListState", () => {
  it("leaves out the search, the page and the filters, and keeps the rest", () => {
    assert.deepEqual(withoutListState({ q: "glacier", page: "2", missing: "en", "filter.region": "bern", tab: "x" }), { tab: "x" });
    assert.deepEqual(withoutListState({}), {});
  });
});
