/** A long list shows one page at a time. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { pageOf } from "../src/lib/paging.js";

const items = Array.from({ length: 23 }, (_, index) => index + 1);

describe("pageOf", () => {
  it("gives the items of the page and their places", () => {
    assert.deepEqual(pageOf(items, 2, 10), { items: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20], page: 2, pages: 3, first: 11, last: 20 });
    assert.deepEqual(pageOf(items, 3, 10), { items: [21, 22, 23], page: 3, pages: 3, first: 21, last: 23 });
  });

  it("keeps the page between the first and the last", () => {
    assert.equal(pageOf(items, 9, 10).page, 3);
    assert.equal(pageOf(items, 0, 10).page, 1);
    assert.equal(pageOf(items, Number.NaN, 10).page, 1);
  });

  it("gives one empty page for an empty list", () => {
    assert.deepEqual(pageOf([], 4, 10), { items: [], page: 1, pages: 1, first: 0, last: 0 });
  });
});
