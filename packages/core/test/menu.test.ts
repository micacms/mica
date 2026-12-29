/** The groups of the editor's menu: the `groups` option of the site. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { collection, createManifest, defineSite, id, menuGroups, readManifest, singleton, text, type MenuGroup } from "../src/internal.js";

const parts = {
  collections: {
    prices: collection({ label: "Prices", fields: { id: id() } }),
    team: collection({ label: "Team", fields: { id: id() } }),
    words: collection({ label: "Words", fields: { id: id() } }),
  },
  singletons: {
    home: singleton({ label: "Home page", fields: { title: text() } }),
    contact: singleton({ label: "Contact", fields: { phone: text() } }),
  },
};
const groups: MenuGroup[] = [
  { label: "Pages", items: ["home"] },
  { label: "Content", items: ["prices", "team"] },
  { label: "General", items: ["contact", "words"] },
];
const manifest = (value: unknown) => ({ ...JSON.parse(JSON.stringify(createManifest(defineSite(parts), "test"))), groups: value });

describe("the groups of the menu", () => {
  it("mix collections and singletons, in the order of the model, also from a manifest", () => {
    const site = defineSite({ ...parts, groups });
    assert.deepEqual(menuGroups(site), groups);
    const read = readManifest(JSON.parse(JSON.stringify(createManifest(site, "test"))));
    assert.deepEqual(read.site, site);
    assert.deepEqual(read.warnings, []);
  });

  it("are absent from a site without groups", () => {
    for (const site of [defineSite(parts), defineSite({ ...parts, groups: [] })]) {
      assert.equal(menuGroups(site), null);
      assert.equal("groups" in createManifest(site, "test"), false);
    }
  });

  it("put what is in no group into a last one without a label", () => {
    assert.deepEqual(menuGroups(defineSite({ ...parts, groups: [groups[2]!] })), [groups[2], { label: null, items: ["prices", "team", "home"] }]);
  });

  for (const [what, value, message] of [
    ["an unknown name", [{ label: "Pages", items: ["homePage"] }], /groups name "homePage", which is not a collection or a singleton/],
    ["a name in two groups", [...groups, { label: "More", items: ["team"] }], /groups name "team" twice/],
    ["an empty label", [{ label: " ", items: ["home"] }], /groups have a label at position 1 that must be a text that is not empty/],
    ["a group without items", [{ label: "Pages", items: [] }], /groups have no items in "Pages"/],
  ] as const) {
    it(`refuse ${what} in the model, and a reader leaves them out with a warning`, () => {
      assert.throws(() => defineSite({ ...parts, groups: value as unknown as MenuGroup[] }), message);
      const read = readManifest(manifest(value));
      assert.equal(read.site.groups, undefined);
      assert.match(read.warnings.join("\n"), message);
    });
  }

  it("leave a manifest readable whose groups are no list of groups", () => {
    for (const value of ["Pages", null, [null], [{ label: "Pages" }]]) {
      const read = readManifest(manifest(value));
      assert.equal(read.site.groups, undefined);
      assert.equal(read.warnings.length, 1);
    }
  });
});
