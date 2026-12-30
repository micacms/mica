/**
 * Puts a bundle beside the content, where Mica finds it. It is one commit without a past, at a ref that is no branch: a
 * clone does not get it, no pipeline starts, and the content does not change. The same bundle is the same commit, so
 * nobody loads it again.
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { previewRefOf } from "@micacms/core/internal";

import { FORMAT, type Manifest } from "./contract.js";

const DATE = "2000-01-01T00:00:00Z";

export interface PushedBundle {
  ref: string;
  commit: string;
  /** False when the repository had this bundle already. */
  isNew: boolean;
}

type Git = (args: string[], env?: Record<string, string>) => string;

const gitIn = (folder: string): Git => (args, env = {}) =>
  execFileSync("git", args, { cwd: folder, env: { ...process.env, ...env }, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();

/** Git would take a name that starts with a dash as an option. */
function checkName(branch: string): void {
  if (branch.startsWith("-")) throw new Error(`\`${branch}\` is no name of a branch.`);
}

/** Runs Git, and gives a message for a person when it fails. Git's own one is above it. */
function orSay<T>(work: () => T, message: string): T {
  try {
    return work();
  } catch {
    throw new Error(message);
  }
}

/**
 * The branch whose preview a push from the repository of `content` changes: `named`, or the one of the checkout. It
 * throws when a push cannot work, so that nobody waits for the build first.
 */
export function branchToPush(content: string, named?: string): string {
  const git = gitIn(content);
  const branch = named ?? orSay(() => git(["rev-parse", "--abbrev-ref", "HEAD"]), `${content} is in no Git repository with a commit.`);
  // As in CI: a guess could put the templates of a pull request into the preview of the website.
  if (branch === "HEAD") throw new Error("The repository with the content is on no branch, as often in CI. Name the branch that Mica edits: --branch main");
  checkName(branch);
  const found = orSay(() => git(["ls-remote", "--", "origin", `refs/heads/${branch}`]), "Git could not read the remote `origin` of the repository with the content. Its message is above.");
  if (!found) throw new Error(`The remote \`origin\` has no branch \`${branch}\`. Name the branch that Mica edits: --branch main`);
  return branch;
}

/** Pushes the bundle in `folder` to the remote `origin` of the Git repository that holds `content`, for one branch of it. Git uses the sign-in of that repository. */
export function pushBundle(folder: string, content: string, branch: string): PushedBundle {
  checkName(branch);
  const { format } = JSON.parse(readFileSync(join(folder, "manifest.json"), "utf8")) as Manifest;
  if (format !== FORMAT) throw new Error(`The bundle has the format ${format}, and this command pushes ${FORMAT}. Build it again.`);
  const temporary = mkdtempSync(join(tmpdir(), "mica-preview-"));
  const git = gitIn(content);
  // The bundle is the work tree here, with an index of its own: the files and the index of the repository stay as they are.
  const own = (...args: string[]): string =>
    git(["-c", "user.name=Mica", "-c", "user.email=mica@example.invalid", "-c", "core.autocrlf=false", "-c", "commit.gpgSign=false", ...args], {
      GIT_DIR: git(["rev-parse", "--absolute-git-dir"]),
      GIT_WORK_TREE: resolve(folder),
      GIT_INDEX_FILE: join(temporary, "index"),
      GIT_AUTHOR_DATE: DATE,
      GIT_COMMITTER_DATE: DATE,
    });
  try {
    const ref = previewRefOf(branch);
    own("-C", resolve(folder), "add", "--all", "--force", ".");
    const commit = own("commit-tree", own("write-tree"), "-m", "Preview bundle");
    const isNew = !git(["ls-remote", "--", "origin", ref]).startsWith(commit);
    // The hooks of the repository are for its branches.
    if (isNew) {
      orSay(
        () => git(["push", "--quiet", "--force", "--no-verify", "--", "origin", `${commit}:${ref}`]),
        "Git could not push to the remote `origin`. Its message is above. A CI job needs the right to write: in GitHub Actions `permissions: contents: write`, in GitLab the setting that lets job tokens push to the repository.",
      );
    }
    return { ref, commit, isNew };
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}
