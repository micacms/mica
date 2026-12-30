/**
 * The templates of the website for the preview container (ADR 61). `mica preview push` puts them as a bundle beside the
 * content (ADR 60). Mica brings the newest one onto its volume after each sync, where the container finds it:
 *
 *   preview/current.json   { "commit": "<commit>", "before": "<commit>" }
 *   preview/<commit>/      the files of the bundle
 *
 * `before` is the bundle that the container ran when the newest one came. It goes on with it when the newest does not start.
 * The container has no Git and no token. Mica never runs a file of the bundle.
 */

import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rename, rm } from "node:fs/promises";
import { join } from "node:path";

import { previewRefOf } from "@micacms/core/internal";
import { GitError, type GitRunner, type Logger } from "@micacms/runtime";

import { NETWORK_CALL_MS, writeMarker } from "./clone.js";

const UNFINISHED = ".unfinished";

export interface PreviewBundleOptions {
  git: GitRunner;
  dataDir: string;
  branch: string;
  logger: Logger;
  /** Takes the secrets out of a message. */
  clean(text: string): string;
  /** The commit that the container says it runs, or null without an answer. */
  inUse(): Promise<string | null>;
}

/** Returns a function for the time after a sync, with the remote lock. A failure is in the log only: it stops no sync and no publication. */
export function previewBundle({ git, dataDir, branch, logger, clean, inUse }: PreviewBundleOptions): () => Promise<void> {
  const home = join(dataDir, "preview");
  const marker = join(home, "current.json");
  const ref = previewRefOf(branch);
  let lastProblem = "";

  const marked = async (): Promise<{ commit: string | null; before?: string | null }> => {
    const text = await readFile(marker, "utf8").catch(() => null);
    return text ? (JSON.parse(text) as { commit: string; before?: string | null }) : { commit: null };
  };

  const bringIn = async (): Promise<void> => {
    // With the star, a repository without a bundle is no error. The clone has no large files by default, and a bundle needs all of its own.
    await git.run(["fetch", "--quiet", "--no-tags", "--no-filter", "--no-write-fetch-head", "--prune", "origin", `+${ref}*:${ref}*`], { timeoutMs: NETWORK_CALL_MS });
    const commit = await git.tryRun(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);
    if (!commit) return rm(marker, { force: true });
    const { commit: previous, before: last } = await marked();
    const folder = join(home, commit);
    if (previous === commit && existsSync(folder)) return;

    const unfinished = folder + UNFINISHED;
    await rm(unfinished, { recursive: true, force: true });
    await mkdir(unfinished, { recursive: true });
    // An index of its own, and only the attributes of the bundle: the clone's files and drafts are not part of this.
    const env = { GIT_INDEX_FILE: join(home, "index"), GIT_ATTR_SOURCE: commit };
    await git.run(["read-tree", commit], { env });
    await git.run(["checkout-index", "--all", "--force", `--prefix=${unfinished}/`], { env });
    await rm(folder, { recursive: true, force: true });
    await rename(unfinished, folder);
    // With the dev server, the container names a commit of the website: that is no folder here.
    const [running, there] = [await inUse(), await readdir(home)];
    const before = [running, last, previous].find((one) => one && one !== commit && there.includes(one)) ?? null;
    await writeMarker(marker, { commit, before });
    logger.info("The preview has new templates", { commit });

    // The ones before stay: pages that are open can still ask for their files.
    const keep = new Set([commit, before, previous, "current.json"]);
    for (const name of there) if (!keep.has(name)) await rm(join(home, name), { recursive: true, force: true });
  };

  return async () => {
    try {
      await bringIn();
      lastProblem = "";
    } catch (error) {
      const problem = clean(error instanceof GitError ? error.stderr.trim() : String(error));
      if (problem !== lastProblem) logger.warn("Mica could not bring in the templates for the preview", { error: problem });
      lastProblem = problem;
    }
  };
}
