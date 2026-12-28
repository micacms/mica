/** A selection for Publish is checked against what the commit will hold. Core's `changes.test.ts` checks the rules. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { analyseChanges, collection, defineSite, id, memorySource, relation, text, type ContentChange } from "@micacms/core/internal";

import { overlaySource } from "../src/workspace/tree.js";

const model = defineSite({
  collections: {
    team: collection({ label: "Team", labelSingular: "Person", fields: { name: text(), id: id({ from: "name" }) } }),
    news: collection({
      label: "News",
      labelSingular: "Article",
      fields: { title: text(), id: id({ from: "title" }), author: relation({ collection: "team" }) },
    }),
  },
});

const files = {
  "team/anna/index.json": JSON.stringify({ name: "Anna", id: "anna" }),
  "news/hello/index.json": JSON.stringify({ title: "Hello", id: "hello", author: "anna" }),
};

const update = (path: string): ContentChange => ({ path, kind: "update" });

const messages = (result: Awaited<ReturnType<typeof analyseChanges>>) =>
  result.validation.problems.flatMap((problem) =>
    problem.issues.map((issue) => `${problem.label}: ${issue.path ? `${issue.path}: ` : ""}${issue.message}`),
  );

describe("references in a selection", () => {
  it("checks what the commit holds, not the drafts that stay behind", async () => {
    // Bob is a new draft; the article links to him, but only the article is selected.
    const head = memorySource(files);
    const tree = memorySource({
      ...files,
      "team/bob/index.json": JSON.stringify({ name: "Bob", id: "bob" }),
      "news/hello/index.json": JSON.stringify({ title: "Hello", id: "hello", author: "bob" }),
    });
    const selected = ["news/hello/index.json"];
    const result = await analyseChanges(model, overlaySource(head, tree, selected), [update(selected[0]!)]);
    assert.deepEqual(messages(result), ['Article: Hello: author: Links to "bob" in Team, which does not exist.']);

    const both = ["news/hello/index.json", "team/bob/index.json"];
    const together = await analyseChanges(model, overlaySource(head, tree, both), [update(both[0]!), { path: both[1]!, kind: "create" }]);
    assert.deepEqual(messages(together), []);
  });
});

describe("overlaySource", () => {
  it("reads and lists the selected paths from the top, everything else from the base", async () => {
    const base = memorySource({ "team/a.json": "a", "team/b.json": "b", "media/x.png": "x" });
    const top = memorySource({ "team/b.json": "B", "team/c.json": "c", "news/new/index.json": "{}" });
    const overlay = overlaySource(base, top, ["team/a.json", "team/c.json", "news/new/index.json"]);

    assert.equal(await overlay.read("team/a.json"), null);
    assert.equal(await overlay.read("team/b.json"), "b");
    assert.equal(await overlay.read("team/c.json"), "c");
    assert.deepEqual((await overlay.list("team")).map((item) => item.name).sort(), ["b.json", "c.json"]);
    assert.deepEqual(await overlay.list("news"), [{ name: "new", type: "directory" }]);
  });
});
