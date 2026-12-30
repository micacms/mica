/** The way of the bundle to the repository with the content. */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { FORMAT } from "../src/app-preview/contract.js";
import { branchToPush, pushBundle } from "../src/app-preview/push.js";

test("the bundle has a place for each branch, a clone does not get it, and the same bundle is not pushed again", (context) => {
  const place = mkdtempSync(join(tmpdir(), "mica-push-test-"));
  context.after(() => rmSync(place, { recursive: true, force: true }));
  const [host, bundle, site, clone] = [join(place, "host.git"), join(place, "bundle"), join(place, "site"), join(place, "clone")];
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  const manifest = (format: number) => writeFileSync(join(bundle, "manifest.json"), JSON.stringify({ format }));

  git("init", "--quiet", "--initial-branch=main", site);
  assert.throws(() => branchToPush(site), /no Git repository with a commit/);
  git("-C", site, "-c", "user.name=T", "-c", "user.email=t@example.invalid", "commit", "--quiet", "--allow-empty", "--no-verify", "-m", "Content");
  assert.throws(() => branchToPush(site), /could not read the remote `origin`/);
  git("clone", "--quiet", "--bare", site, host);
  git("-C", host, "branch", "staging");
  git("-C", site, "remote", "add", "origin", host);
  mkdirSync(join(bundle, "server"), { recursive: true });
  writeFileSync(join(bundle, "server/entry.mjs"), "export {};\n");
  manifest(FORMAT);

  assert.equal(branchToPush(site), "main");
  assert.equal(branchToPush(site, "staging"), "staging");
  assert.throws(() => branchToPush(site, "mian"), /has no branch `mian`/);
  assert.throws(() => branchToPush(site, "--upload-pack=touch x"), /is no name of a branch/);
  git("-C", site, "checkout", "--quiet", "--detach");
  assert.throws(() => branchToPush(site), /is on no branch/);

  const first = pushBundle(bundle, site, "main");
  assert.deepEqual([first.ref, first.isNew], ["refs/mica/previews/main", true]);
  assert.deepEqual(pushBundle(bundle, site, "main"), { ...first, isNew: false });
  assert.equal(pushBundle(bundle, site, "staging").ref, "refs/mica/previews/staging");
  assert.equal(git("-C", host, "ls-tree", "-r", "--name-only", first.ref), "manifest.json\nserver/entry.mjs");

  writeFileSync(join(bundle, "server/entry.mjs"), "export const other = true;\n");
  assert.equal(pushBundle(bundle, site, "main").isNew, true);
  assert.equal(git("-C", host, "rev-list", "--count", first.ref), "1");
  assert.equal(git("-C", host, "for-each-ref", "--format=%(refname:short)", "refs/heads"), "main\nstaging");
  assert.equal(git("-C", site, "status", "--porcelain"), "");
  git("clone", "--quiet", host, clone);
  assert.equal(git("-C", clone, "for-each-ref", "refs/mica"), "");

  manifest(FORMAT - 1);
  assert.throws(() => pushBundle(bundle, site, "main"), /Build it again/);
});
