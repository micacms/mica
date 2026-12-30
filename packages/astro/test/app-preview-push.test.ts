/** The way of the bundle to the repository with the content. */

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { FORMAT } from "../src/app-preview/contract.js";

const PUSH = fileURLToPath(new URL("../src/app-preview/push.ts", import.meta.url));

test("the bundle has a place for each branch, a clone does not get it, and the same bundle is not pushed again", (context) => {
  const place = mkdtempSync(join(tmpdir(), "mica-push-test-"));
  context.after(() => rmSync(place, { recursive: true, force: true }));
  const [host, bundle, clone] = [join(place, "host.git"), join(place, "bundle"), join(place, "clone")];
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  const push = (...more: string[]) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, ["--import", "tsx", PUSH, bundle, host, ...more], { encoding: "utf8" });
    return { status, text: stdout + stderr };
  };
  const manifest = (format: number) => writeFileSync(join(bundle, "manifest.json"), JSON.stringify({ format }));

  git("init", "--quiet", "--bare", "--initial-branch=main", host);
  git("-C", host, "update-ref", "refs/heads/main", git("-C", host, "-c", "user.name=T", "-c", "user.email=t@example.invalid", "commit-tree", "-m", "Content", git("-C", host, "hash-object", "-t", "tree", "-w", "--stdin")));
  mkdirSync(join(bundle, "server"), { recursive: true });
  writeFileSync(join(bundle, "server/entry.mjs"), "export {};\n");
  manifest(FORMAT);

  assert.match(push().text, /The bundle is at refs\/mica\/previews\/main/);
  assert.match(push().text, /has this bundle already/);
  assert.match(push("staging").text, /The bundle is at refs\/mica\/previews\/staging/);
  assert.equal(git("-C", host, "ls-tree", "-r", "--name-only", "refs/mica/previews/main"), "manifest.json\nserver/entry.mjs");

  writeFileSync(join(bundle, "server/entry.mjs"), "export const other = true;\n");
  assert.match(push().text, /The bundle is at/);
  assert.equal(git("-C", host, "rev-list", "--count", "refs/mica/previews/main"), "1");
  assert.equal(git("-C", host, "for-each-ref", "--format=%(refname)", "refs/heads"), "refs/heads/main");
  git("clone", "--quiet", host, clone);
  assert.equal(git("-C", clone, "for-each-ref", "refs/mica"), "");

  manifest(FORMAT - 1);
  const old = push();
  assert.notEqual(old.status, 0);
  assert.match(old.text, /Build it again/);
});
