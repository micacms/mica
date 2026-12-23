import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { defineSite, type PluginIssue, type PluginIssuesRequest } from "@micacms/core/internal";

import type { LoadedPlugins, PluginStatus } from "../src/plugins.js";
import { adviceOn } from "../src/services/advice.js";
import { createLogger } from "../src/lib/logger.js";
import { createHarness, testSite } from "./helpers.js";

type Hook = (request: PluginIssuesRequest) => unknown;

function loaded(hooks: Record<string, Hook>): LoadedPlugins {
  const status = (name: string): PluginStatus => ({ name, package: `mica-plugin-${name}`, state: "loaded", version: "1.0.0", hosts: [], env: [], provides: ["issues"], problem: null });
  return { statuses: Object.keys(hooks).map(status), servers: new Map(Object.entries(hooks).map(([name, issues]) => [name, { issues }])), permitted: null };
}

const fields = testSite.collections.projects!.fields;
const document = { kind: "entry", collection: "projects", id: "a" } as const;
const logger = createLogger({ level: "silent", pretty: false });
const entries = async () => [];
const ask = (hooks: Record<string, Hook>, data: Record<string, unknown>, timeoutMs?: number) =>
  adviceOn({ plugins: loaded(hooks), named: [], entries, logger, ...(timeoutMs ? { timeoutMs } : {}) }, document, fields, data);

/** Marks each "teh". */
const teh: Hook = ({ texts }) =>
  texts.flatMap(({ path, text }): PluginIssue[] =>
    [...text.matchAll(/teh/g)].map((match) => ({ path, range: { start: match.index, end: match.index + 3 }, message: "Unknown word.", suggestions: ["the"] })),
  );

describe("the advice of plugins", () => {
  it("names the words and their occurrence, also in rich text", async () => {
    const { items, failed } = await ask({ spell: teh }, { title: "teh end", summary: "See **teh** `teh` and [teh](/teh)." });
    assert.deepEqual(failed, []);
    assert.deepEqual(items.map((item) => [item.path, item.quote]), [
      ["title", { text: "teh", occurrence: 0 }],
      ["summary", { text: "teh", occurrence: 0 }],
      ["summary", { text: "teh", occurrence: 1 }],
    ]);
    assert.deepEqual(items[0], { plugin: "spell", path: "title", message: "Unknown word.", suggestions: ["the"], quote: { text: "teh", occurrence: 0 }, add: null });
  });

  it("goes on without a plugin that throws, is late, or gives a wrong answer", async () => {
    const { items, failed } = await ask(
      {
        spell: teh,
        throws: () => {
          throw new Error("no");
        },
        late: () => new Promise(() => {}),
        list: () => ({}),
        path: () => [{ path: "other", message: "x" }],
        range: () => [{ path: "title", message: "x", range: { start: 2, end: 99 } }],
        noRange: () => [{ path: "title", message: "x", range: null }],
        noPlace: () => [{ path: "title", message: "x", suggestions: ["y"] }],
        message: () => [{ path: "title" }],
        add: () => [{ path: "title", message: "x", add: { label: "Add", collection: "team", data: { name: "teh" } } }],
      },
      { title: "teh" },
      50,
    );
    assert.equal(items.length, 1);
    assert.deepEqual(failed, ["throws", "late", "list", "path", "range", "noRange", "noPlace", "message", "add"]);
  });

  it("gives each plugin a copy of the data", async () => {
    const seen: unknown[] = [];
    const data = { title: "teh" };
    await ask(
      {
        first: (request) => {
          request.data["title"] = "changed";
          return [];
        },
        second: (request) => {
          seen.push(request.data["title"]);
          return [];
        },
      },
      data,
    );
    assert.deepEqual(seen, ["teh"]);
    assert.equal(data.title, "teh");
  });

  it("gives a plugin the entries of its collections only, and lets it propose an entry there", async () => {
    let given: unknown;
    const hook: Hook = ({ collections }) => {
      given = collections;
      return [{ path: "title", message: "Unknown word.", add: { label: "Add to the team", collection: "team", data: { name: "teh" } } }];
    };
    const named = [{ name: "spell", package: "mica-plugin-spell", collections: ["team"] }];
    const { items, failed } = await adviceOn(
      { plugins: loaded({ spell: hook }), named, logger, entries: async (collection) => [{ id: "ann", data: { name: `Ann of ${collection}` } }] },
      document,
      fields,
      { title: "teh" },
    );
    assert.deepEqual(failed, []);
    assert.deepEqual(given, { team: [{ id: "ann", data: { name: "Ann of team" } }] });
    assert.deepEqual(items[0]!.add, { label: "Add to the team", collection: "team", data: { name: "teh" } });
  });

  it("answers for a saved entry and for settings, with the options of the model", async () => {
    const options: unknown[] = [];
    const hook: Hook = (request) => {
      options.push(request.options);
      return teh(request);
    };
    const site = defineSite({ collections: testSite.collections, singletons: testSite.singletons, plugins: [{ name: "spell", package: "mica-plugin-spell", options: { strict: true } }] });
    const plugins = loaded({ spell: hook });
    const harness = await createHarness({}, { site, plugins: { loaded: plugins, load: async () => plugins } });
    try {
      const write = (path: string, method: string, body: unknown) =>
        harness.request(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      assert.equal((await write("/api/admin/collections/projects/entries", "POST", { data: { title: "teh house" } })).status, 201);
      assert.equal((await write("/api/admin/singletons/settings", "PUT", { data: { siteName: "teh site" } })).status, 200);

      const entry = (await (await harness.request("/api/admin/collections/projects/entries/teh-house/advice")).json()) as { items: unknown[] };
      const settings = (await (await harness.request("/api/admin/singletons/settings/advice")).json()) as { items: Array<{ path: string }> };
      assert.equal(entry.items.length, 1);
      assert.equal(settings.items[0]!.path, "siteName");
      assert.deepEqual(options, [{ strict: true }, { strict: true }]);
      assert.equal((await harness.request("/api/admin/collections/projects/entries/none/advice")).status, 404);
      assert.equal(((await (await harness.request("/api/admin/schema")).json()) as { advice: boolean }).advice, true);
    } finally {
      await harness.close();
    }
  });
});
