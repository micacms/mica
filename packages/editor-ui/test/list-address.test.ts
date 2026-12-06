/** A list's search and page are in the address, but are not a new view. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { withoutListState } from "../src/lib/list-address.js";

describe("withoutListState", () => {
  it("leaves out the search and the page, and keeps the rest", () => {
    assert.deepEqual(withoutListState({ q: "glacier", page: "2", missing: "en" }), { missing: "en" });
    assert.deepEqual(withoutListState({}), {});
  });
});
