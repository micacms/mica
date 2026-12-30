/** Where the content is in Mica's clone. */

import { existsSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

/** The file that the website's build writes into the content root, as Mica finds it. */
const MANIFEST = join(".mica", "schema.json");
/** Folders that hold no content root: Git's own, and installed packages. */
const NO_ROOT = new Set([".git", "node_modules"]);

/** A path in the repository, with `/` on every system. */
const portable = (path: string): string => path.split(sep).join("/");

/**
 * The content root, relative to the repository: `configured` (MICA_CONTENT_PATH),
 * else the one folder with `.mica/schema.json`, as Mica finds it. Null while
 * there is none, such as before Mica's first clone.
 */
export function contentRootIn(repository: string, configured?: string): string | null {
  // As Mica reads it: `/content/` is `content`.
  const named = configured?.replace(/^\/+|\/+$/g, "");
  if (named) return existsSync(join(repository, named, MANIFEST)) ? portable(named) : null;
  if (!existsSync(repository)) return null;
  const found: string[] = [];
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (!entry.isDirectory() || NO_ROOT.has(entry.name)) continue;
      const path = join(folder, entry.name);
      if (existsSync(join(path, MANIFEST))) found.push(portable(relative(repository, path)));
      else walk(path);
    }
  };
  walk(repository);
  if (found.length > 1) throw new Error(`The repository has more than one content root: ${found.join(", ")}. Set MICA_CONTENT_PATH to the one that Mica edits.`);
  return found[0] ?? null;
}
