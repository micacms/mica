/** The content in the editor's menu, with and without the groups of the model. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Schema } from "@/api";
import { menuSections } from "../src/lib/menu.js";

const schema = {
  collections: [{ name: "prices", label: "Prices", icon: "tag" }, { name: "words", label: "Words", icon: null }],
  singletons: [{ name: "home", label: "Home page", icon: "home" }, { name: "contact", label: "Contact", icon: null }],
  groups: null,
} as unknown as Schema;
const shown = (value: Schema) => menuSections(value).map(({ heading, items, media }) => [heading, items.map((item) => item.label), media]);

describe("the content in the menu", () => {
  it("is the collections with the media, then the singletons, without groups", () => {
    assert.deepEqual(shown(schema), [["Content", ["Prices", "Words"], true], ["Settings", ["Home page", "Contact"], false]]);
    assert.deepEqual(shown({ ...schema, singletons: [] }), [["Content", ["Prices", "Words"], true]]);
    assert.deepEqual(menuSections(null), []);
  });

  it("follows the groups of the model, with a heading for the rest", () => {
    const groups = [{ label: "Pages", items: ["home"] }, { label: "General", items: ["contact", "words"] }, { label: null, items: ["prices"] }];
    assert.deepEqual(shown({ ...schema, groups }), [["Pages", ["Home page"], false], ["General", ["Contact", "Words"], false], ["Other", ["Prices"], false]]);
    const [pages, general] = menuSections({ ...schema, groups });
    assert.deepEqual(pages!.items[0]!.to, { name: "singleton", params: { name: "home" } });
    assert.deepEqual(general!.items[1]!.to, { name: "collection", params: { collection: "words" } });
  });
});
