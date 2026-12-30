/** The templates for the preview container, from a real Git host on loopback onto Mica's volume. */

import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, it } from "node:test";

import { createLogger } from "@micacms/runtime";

import { cloneLayout, openClone } from "../src/workspace/clone.js";
import { parseRemote } from "../src/workspace/credentials.js";
import { managedEnvironment } from "../src/workspace/isolation.js";
import { previewBundle } from "../src/workspace/preview-bundle.js";
import { devGit, seedRepository, startGitHost, type GitHost } from "./git-http.js";

const TOKEN = "test-token-6f1c2a";
let host: GitHost;
before(async () => void (host = await startGitHost(TOKEN)));
after(() => host.close());

/** Pushes a bundle as `mica preview push` does: one commit without a past. */
function push(files: Record<string, string>, ref = "refs/mica/previews/main"): string {
  const folder = mkdtempSync(join(tmpdir(), "mica-bundle-"));
  devGit(folder, "init", "--quiet");
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(folder, path, ".."), { recursive: true });
    writeFileSync(join(folder, path), text);
  }
  devGit(folder, "add", "--all", "--force");
  const commit = devGit(folder, "commit-tree", devGit(folder, "write-tree"), "-m", "Preview bundle");
  devGit(folder, "push", "--quiet", "--force", host.bare("site"), `${commit}:${ref}`);
  return commit;
}

it("brings the newest templates onto the volume, and keeps the ones before", async () => {
  seedRepository(host, "site", {
    "content/.mica/schema.json": '{"protocolVersion":1}\n',
    "content/theme.json": '{"color":"red"}\n',
    // The repository gives its scripts to Git LFS: that is not for the files of the bundle.
    ".gitattributes": "*.js filter=lfs diff=lfs merge=lfs -text\n",
  });
  const layout = cloneLayout(mkdtempSync(join(tmpdir(), "mica-data-")));
  const remote = parseRemote(host.url("site"));
  const env = managedEnvironment({ remote, cloneDir: layout.repositoryDir, username: "oauth2", token: TOKEN });
  const warnings: string[] = [];
  const logger = { ...createLogger({ level: "silent", pretty: false }), warn: (text: string) => void warnings.push(text) };
  const { git } = await openClone({ layout, url: remote.url, branch: "main", root: null, env, logger });
  const home = join(layout.dataDir, "preview");
  let inUse: string | null = null;
  const bringIn = previewBundle({ git, dataDir: layout.dataDir, branch: "main", logger, clean: (text) => text, inUse: async () => inUse });
  const current = () => (JSON.parse(readFileSync(join(home, "current.json"), "utf8")) as { commit: string }).commit;

  // A website without a bundle is the usual case, and no problem.
  await bringIn();
  assert.deepEqual([existsSync(join(home, "current.json")), warnings], [false, []]);

  const first = push({ "manifest.json": "{}", "server/entry.js": "one\r\n", "client/.well-known/x": "x" });
  // Another branch, whose name begins the same.
  push({ "manifest.json": "{}", "other.txt": "" }, "refs/mica/previews/main-2");
  await bringIn();
  assert.equal(current(), first);
  assert.equal(readFileSync(join(home, first, "server/entry.js"), "utf8"), "one\r\n");
  assert.ok(existsSync(join(home, first, "client/.well-known/x")));
  assert.equal(devGit(layout.repositoryDir, "status", "--porcelain"), "", "the clone and its index are as before");

  const second = push({ "manifest.json": "{}", "server/entry.js": "two\n" });
  await bringIn();
  await bringIn();
  assert.equal(current(), second);
  assert.deepEqual(readdirSync(home).sort(), [first, second, "current.json"].sort());
  inUse = second;
  const third = push({ "manifest.json": "{}", "server/entry.js": "three\n" });
  await bringIn();
  assert.deepEqual(readdirSync(home).sort(), [second, third, "current.json"].sort());

  // The container could not start the third one: the one that it runs stays, however many come.
  const fourth = push({ "manifest.json": "{}", "server/entry.js": "four\n" });
  await bringIn();
  const fifth = push({ "manifest.json": "{}", "server/entry.js": "five\n" });
  // It is away for a moment.
  inUse = null;
  await bringIn();
  assert.deepEqual(readdirSync(home).sort(), [second, fourth, fifth, "current.json"].sort());
  assert.equal((JSON.parse(readFileSync(join(home, "current.json"), "utf8")) as { before: string }).before, second);

  // A host that does not answer: the templates stay.
  await git.run(["remote", "set-url", "origin", host.url("nothing-here")]);
  await bringIn();
  await bringIn();
  assert.deepEqual([current(), warnings.length], [fifth, 1]);
  await git.run(["remote", "set-url", "origin", host.url("site")]);

  // Without its bundle, the website has the preview of before again.
  devGit(host.bare("site"), "update-ref", "-d", "refs/mica/previews/main");
  await bringIn();
  assert.equal(existsSync(join(home, "current.json")), false);
});
