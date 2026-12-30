#!/usr/bin/env node
/**
 * Puts the bundle beside the content, where Mica finds it:
 *   node push.js <folder of the bundle> <Git address of the content> [branch of the content]
 * Without a branch, it is the default one of the repository. The bundle is one commit without a past, at a ref that is
 * no branch: a clone does not get it, no pipeline starts, and the content does not change. The same bundle is the same
 * commit, so nobody loads it again.
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { FORMAT, refOf, type Manifest } from "./contract.js";

const [folder, address, branch] = process.argv.slice(2);
if (!folder || !address) throw new Error("Use: push.js <folder of the bundle> <Git address of the content> [branch of the content]");
const { format } = JSON.parse(readFileSync(join(folder, "manifest.json"), "utf8")) as Manifest;
if (format !== FORMAT) throw new Error(`The bundle has the format ${format}, and this command pushes ${FORMAT}. Build it again.`);

const place = mkdtempSync(join(tmpdir(), "mica-app-preview-"));
const DATE = "2000-01-01T00:00:00Z";
const git = (...args: string[]): string =>
  execFileSync("git", ["-c", "user.name=Mica", "-c", "user.email=mica@example.invalid", "-c", "core.autocrlf=false", ...args], {
    env: { ...process.env, GIT_DIR: place, GIT_WORK_TREE: resolve(folder), GIT_AUTHOR_DATE: DATE, GIT_COMMITTER_DATE: DATE },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
function defaultBranch(): string {
  const name = /^ref: refs\/heads\/(\S+)\s+HEAD$/m.exec(git("ls-remote", "--symref", address!, "HEAD"))?.[1];
  if (!name) throw new Error("The repository names no default branch. Give the branch of the content.");
  return name;
}
try {
  git("init", "--quiet");
  const ref = refOf(branch ?? defaultBranch());
  git("add", "--all", "--force");
  const made = git("commit-tree", git("write-tree"), "-m", "Preview bundle");
  if (git("ls-remote", address, ref).startsWith(made)) console.log(`${ref} has this bundle already: ${made.slice(0, 8)}`);
  else {
    git("push", "--quiet", "--force", address, `${made}:${ref}`);
    console.log(`The bundle is at ${ref}: ${made.slice(0, 8)}`);
  }
} finally {
  rmSync(place, { recursive: true, force: true });
}
