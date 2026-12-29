#!/usr/bin/env node
/**
 * Puts the bundle beside the content, where the app finds it:
 *   node push.js <folder of the bundle> <Git address of the content>
 * It is one commit without a past, at a ref that is no branch: a clone does not get it, no pipeline starts, and the
 * content does not change.
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import type { Manifest } from "./finish.js";

const REF = "refs/mica/preview";
const [folder, address] = process.argv.slice(2);
if (!folder || !address) throw new Error("Use: push.js <folder of the bundle> <Git address of the content>");

const { commit } = JSON.parse(readFileSync(join(folder, "manifest.json"), "utf8")) as Manifest;
const place = mkdtempSync(join(tmpdir(), "mica-app-preview-"));
const git = (...args: string[]): string =>
  execFileSync("git", ["-c", "user.name=Mica", "-c", "user.email=mica@example.invalid", "-c", "core.autocrlf=false", ...args], {
    env: { ...process.env, GIT_DIR: place, GIT_WORK_TREE: resolve(folder) },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
try {
  git("init", "--quiet");
  git("add", "--all", "--force");
  const made = git("commit-tree", git("write-tree"), "-m", `App preview${commit ? ` of ${commit.slice(0, 8)}` : ""}`);
  git("push", "--quiet", "--force", address, `${made}:${REF}`);
  console.log(`The bundle is at ${REF}: ${made.slice(0, 8)}`);
} finally {
  rmSync(place, { recursive: true, force: true });
}
