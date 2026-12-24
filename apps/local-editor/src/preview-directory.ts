/** Where the local editor keeps the small previews of images: a cache that the developer can delete. */

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** `node_modules/.cache/mica` of the project, where Git and `astro dev` do not look, else the temporary folder. One folder for each content root. */
export function previewDirectory(contentRoot: string): string {
  const name = `image-previews-${createHash("sha256").update(contentRoot).digest("hex").slice(0, 8)}`;
  for (let folder = path.resolve(contentRoot); ; folder = path.dirname(folder)) {
    const modules = path.join(folder, "node_modules");
    if (existsSync(modules)) return path.join(modules, ".cache", "mica", name);
    if (path.dirname(folder) === folder) return path.join(tmpdir(), "mica", name);
  }
}
