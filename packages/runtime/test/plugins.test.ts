import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";

import { createManifest, defineSite, MANIFEST_PATH, type Plugin } from "@micacms/core/internal";

import { createPluginLoader, type PluginSource } from "../src/plugins.js";
import { createHarness, testSite } from "./helpers.js";

const roots: string[] = [];
after(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

function tempDir(): string {
  const root = mkdtempSync(join(tmpdir(), "mica-plugins-test-"));
  roots.push(root);
  return root;
}

const DECLARATION = { name: "sample", hosts: ["api.example.com"], env: ["SAMPLE_KEY"], provides: ["issues"] };

/** Writes a plugin package into `<dir>/node_modules/<name>`. */
function writePackage(
  dir: string,
  name: string,
  options: { exports?: unknown; server?: string; files?: Record<string, string> } = {},
): void {
  const root = join(dir, "node_modules", name);
  mkdirSync(root, { recursive: true });
  const manifest = { name, version: "1.2.3", type: "module", exports: options.exports ?? { "./server": "./server.js" } };
  writeFileSync(join(root, "package.json"), JSON.stringify(manifest));
  writeFileSync(
    join(root, "server.js"),
    options.server ?? `export const declaration = ${JSON.stringify(DECLARATION)};\nexport function issues() { return []; }\n`,
  );
  for (const [path, text] of Object.entries(options.files ?? {})) writeFileSync(join(root, path), text);
}

const sample: Plugin = { name: "sample", package: "mica-plugin-sample" };
const folder = (path: string, permitted = [sample.package]): PluginSource => ({ kind: "folder", path, permitted });
const env = { SAMPLE_KEY: "secret value" };

describe("the plugin loader", () => {
  it("loads a permitted plugin from the plugin folder, with its version and declaration", async () => {
    const dir = tempDir();
    writePackage(dir, sample.package);
    const loaded = await createPluginLoader({ source: folder(dir), env })([sample]);

    assert.deepEqual(loaded.statuses, [
      {
        name: "sample",
        package: "mica-plugin-sample",
        state: "loaded",
        version: "1.2.3",
        hosts: ["api.example.com"],
        env: [{ name: "SAMPLE_KEY", set: true }],
        provides: ["issues"],
        problem: null,
      },
    ]);
    assert.equal(typeof loaded.servers.get("sample")?.["issues"], "function");
    assert.deepEqual(loaded.permitted, ["mica-plugin-sample"]);
    assert.doesNotMatch(JSON.stringify(loaded.statuses), /secret value/);
  });

  it("refuses a plugin that provides issues without the function", async () => {
    const dir = tempDir();
    writePackage(dir, sample.package, { server: `export const declaration = ${JSON.stringify(DECLARATION)};` });
    const loaded = await createPluginLoader({ source: folder(dir), env })([sample]);
    assert.equal(loaded.statuses[0]!.state, "failed");
    assert.match(loaded.statuses[0]!.problem!, /has no `issues` function/);
  });

  it("does not load a plugin that MICA_PLUGINS does not permit", async () => {
    const dir = tempDir();
    writePackage(dir, sample.package, { server: "throw new Error('must not run');" });
    const loaded = await createPluginLoader({ source: folder(dir, ["another-package"]), env })([sample]);

    assert.equal(loaded.statuses[0]!.state, "not-permitted");
    assert.match(loaded.statuses[0]!.problem!, /MICA_PLUGINS does not permit the package mica-plugin-sample/);
    assert.equal(loaded.servers.size, 0);
  });

  it("loads no plugin without a source", async () => {
    const loaded = await createPluginLoader({ source: null })([sample]);
    assert.equal(loaded.statuses[0]!.state, "not-permitted");
    assert.deepEqual(loaded.permitted, []);
  });

  it("says that a package is not installed, and looks only in the plugin folder", async () => {
    const parent = tempDir();
    writePackage(parent, sample.package);
    const dir = join(parent, "plugins");
    mkdirSync(dir);
    const loaded = await createPluginLoader({ source: folder(dir), env })([sample]);

    assert.equal(loaded.statuses[0]!.state, "not-installed");
    assert.match(loaded.statuses[0]!.problem!, /not installed in .*plugins.node_modules/);
  });

  it("finds a package of the project in a parent's node_modules, as Node does, and needs no permission", async () => {
    const parent = tempDir();
    writePackage(parent, sample.package);
    const project = join(parent, "site");
    mkdirSync(project);
    const loaded = await createPluginLoader({ source: { kind: "project", path: project }, env })([sample]);

    assert.equal(loaded.statuses[0]!.state, "loaded");
    assert.equal(loaded.permitted, null);
  });

  it("uses the import condition of the ./server export", async () => {
    const dir = tempDir();
    writePackage(dir, sample.package, {
      exports: { ".": "./index.js", "./server": { types: "./server.d.ts", require: "./server.cjs", import: "./server.js" } },
    });
    const loaded = await createPluginLoader({ source: folder(dir), env })([sample]);
    assert.equal(loaded.statuses[0]!.state, "loaded");
  });

  it("refuses a package without a ./server export, or with one outside the package", async () => {
    for (const exports of [{ ".": "./server.js" }, { "./server": "../server.js" }]) {
      const dir = tempDir();
      writePackage(dir, sample.package, { exports });
      const [status] = (await createPluginLoader({ source: folder(dir), env })([sample])).statuses;
      assert.equal(status!.state, "failed");
      assert.equal(status!.version, "1.2.3");
      assert.match(status!.problem!, /has no "\.\/server" entry point/);
    }
  });

  it("turns a plugin off when its server entry point throws", async () => {
    const dir = tempDir();
    writePackage(dir, sample.package, { server: "throw new Error('broken plugin');" });
    const [status] = (await createPluginLoader({ source: folder(dir), env })([sample])).statuses;
    assert.equal(status!.state, "failed");
    assert.match(status!.problem!, /did not load: broken plugin/);
  });

  it("refuses a declaration that is missing, has another name or has a list that is not strings", async () => {
    const servers = [
      "export const hooks = {};",
      `export const declaration = ${JSON.stringify({ ...DECLARATION, name: "other" })};`,
      `export const declaration = ${JSON.stringify({ ...DECLARATION, hosts: "api.example.com" })};`,
    ];
    const problems = [/has no `declaration` export/, /has the name "other", but the model names the plugin "sample"/, /`hosts` that is not a list of strings/];
    for (const [index, server] of servers.entries()) {
      const dir = tempDir();
      writePackage(dir, sample.package, { server });
      const [status] = (await createPluginLoader({ source: folder(dir), env })([sample])).statuses;
      assert.equal(status!.state, "failed");
      assert.match(status!.problem!, problems[index]!);
    }
  });

  it("turns a plugin off when a variable of its declaration is not set, and names the variable", async () => {
    const dir = tempDir();
    writePackage(dir, sample.package);
    const loaded = await createPluginLoader({ source: folder(dir), env: { SAMPLE_KEY: "" } })([sample]);

    assert.equal(loaded.statuses[0]!.state, "failed");
    assert.deepEqual(loaded.statuses[0]!.env, [{ name: "SAMPLE_KEY", set: false }]);
    assert.match(loaded.statuses[0]!.problem!, /not set: SAMPLE_KEY/);
    assert.equal(loaded.servers.size, 0);
  });

  it("refuses every plugin when the plugin folder has a native module", async () => {
    const dir = tempDir();
    writePackage(dir, sample.package, { server: "throw new Error('must not run');", files: { "addon.node": "" } });
    const [status] = (await createPluginLoader({ source: folder(dir), env })([sample])).statuses;
    assert.equal(status!.state, "failed");
    assert.match(status!.problem!, /native module, node_modules.mica-plugin-sample.addon\.node/);
  });
});

describe("the plugins of the runtime", () => {
  it("shows them on the System page, and loads them again for a new model", async () => {
    const dir = tempDir();
    writePackage(dir, sample.package);
    const load = createPluginLoader({ source: folder(dir), env });
    const site = defineSite({ collections: testSite.collections, singletons: testSite.singletons, plugins: [sample] });
    const harness = await createHarness({}, { site, plugins: { loaded: await load([sample]), load } });
    try {
      const body = (await (await harness.request("/api/admin/system")).json()) as {
        plugins: { permitted: string[] | null; items: Array<{ name: string; state: string }> };
      };
      assert.deepEqual(body.plugins.permitted, ["mica-plugin-sample"]);
      assert.deepEqual(body.plugins.items.map(({ name, state }) => ({ name, state })), [{ name: "sample", state: "loaded" }]);

      const next = defineSite({ collections: testSite.collections, singletons: testSite.singletons, plugins: [{ name: "other", package: "mica-plugin-other" }] });
      mkdirSync(join(harness.contentRoot, ".mica"), { recursive: true });
      writeFileSync(join(harness.contentRoot, MANIFEST_PATH), JSON.stringify(createManifest(next, "test")));
      await harness.ctx.refreshModel({ force: true });

      assert.deepEqual(harness.ctx.site.plugins.statuses.map(({ name, state }) => ({ name, state })), [{ name: "other", state: "not-permitted" }]);
      assert.equal(harness.ctx.site.plugins.servers.size, 0);
    } finally {
      await harness.close();
    }
  });
});
