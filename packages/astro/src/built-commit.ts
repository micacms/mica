/**
 * Writes `mica.json` into a build: the commit of the content that the build
 * has. An editor, such as the iPhone app, compares it with what it published,
 * so a person sees when a change is on the website. See docs/adr/0059.
 */

import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

/** At the root of the website. */
export const BUILT_COMMIT_FILE = "mica.json";

/** The loader and `micaPreview()` can load as two copies of this module, in Astro's two module graphs, so this is on `globalThis`. */
const ROOT = Symbol.for("@micacms/astro/built-content-root");
const holder = globalThis as { [ROOT]?: string };

/** From the loader, which knows the content root. */
export const contentIsBuiltFrom = (root: string): void => void (holder[ROOT] = root);

/** The commit of the checkout that the folder is in: with the content in a submodule, the one of the submodule. */
export async function commitOf(folder: string): Promise<string | undefined> {
  try {
    // A container often builds as another user than the owner of the files. This command reads the commit and runs nothing of the repository.
    const { stdout } = await promisify(execFile)("git", ["-c", "safe.directory=*", "-C", folder, "rev-parse", "--verify", "HEAD"]);
    return stdout.trim();
  } catch {
    return undefined;
  }
}

/** From `astro:build:done`. Gives false when the content is not in a Git checkout, or when there is no Git. */
export async function writeBuiltCommit(dir: URL): Promise<boolean> {
  const root = holder[ROOT];
  const commit = root && (await commitOf(root));
  if (!commit) return false;
  await writeFile(fileURLToPath(new URL(BUILT_COMMIT_FILE, dir)), `${JSON.stringify({ commit })}\n`, "utf8");
  return true;
}
