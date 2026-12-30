/**
 * The JSON files of the content that code imports itself, such as the words of
 * a filter: `import words from "../content/labels/index.json"`. They do not go
 * through a loader, so the preview's dev server marks their texts when Vite reads them.
 */

import { realpathSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { relative, sep } from "node:path";

import { entryDataPath, isValidId, type Site } from "@micacms/core/internal";

import { markFields } from "./mark.js";

/** The loader and `micaPreview()` can load as two copies of this module, in Astro's two module graphs, so this is on `globalThis`. */
const STATE = Symbol.for("@micacms/astro/preview-models");
const holder = globalThis as { [STATE]?: Map<string, Pick<Site, "collections" | "singletons">> };

/** The loader tells the model of a content root. */
export function previewModel(root: string, site: Pick<Site, "collections" | "singletons">): void {
  (holder[STATE] ??= new Map()).set(realpathSync(root), site);
}

/** The JSON of an entry or a singleton with its markers, or null for any other file. */
export function markImported(file: string, json: string): string | null {
  for (const [root, site] of holder[STATE] ?? []) {
    const path = relative(root, file).split(sep).join("/");
    const [name = "", ...rest] = path.split("/");
    const id = rest.slice(0, -1).join("/");
    const isEntry = Object.hasOwn(site.collections, name) && isValidId(id);
    const def = isEntry ? site.collections[name] : Object.hasOwn(site.singletons, name) ? site.singletons[name] : undefined;
    if (!def || path !== entryDataPath(name, isEntry ? id : undefined)) continue;
    return JSON.stringify(markFields(def.fields, JSON.parse(json) as Record<string, unknown>, name, isEntry ? id : name));
  }
  return null;
}

/** A JSON file of the content that code imports, with the markers in its texts: for the templates and for the scripts of a page. */
export function importedPlugin() {
  return {
    name: "mica:preview-imported",
    enforce: "pre" as const,
    async load(id: string) {
      if (!id.endsWith(".json") || id.startsWith("\0")) return null;
      try {
        return markImported(id, await readFile(id, "utf8"));
      } catch {
        // Vite reads it itself, and tells what is wrong with it.
        return null;
      }
    },
  };
}
