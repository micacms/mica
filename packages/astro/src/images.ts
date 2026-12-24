/**
 * Image fields reach Astro through its own `image()`, which resolves a path
 * against the entry's file, optimizes the image and gives `ImageMetadata`. A
 * site then needs no helper: `<Image {...entry.data.cover} />`, which is `{ src, alt }`.
 */

import { posix } from "node:path";

import { BLOCK_KEY, type Block, contentPath, type FieldMap, innerFields, isRecord, mapFields, readTextBlocks, textBlockMedia, validateFields, walkFields } from "@micacms/core/internal";

/**
 * Rewrites the paths of `media({ accept: "image" })` fields, which the reader
 * gives from the content root, to paths from the entry's data file.
 */
export function imagePathsFromEntry(
  fields: FieldMap,
  data: Record<string, unknown>,
  dataFile: string,
): Record<string, unknown> {
  const from = posix.dirname(dataFile);
  const relative = (path: unknown): unknown => {
    if (typeof path !== "string" || path === "") return path;
    // Astro's `image()` reads any path it is given: a `..` must not reach it.
    contentPath(path);
    const result = posix.relative(from, path);
    return result.startsWith(".") ? result : `./${result}`;
  };
  // A file at a provider has no path.
  const one = (value: unknown): unknown =>
    isRecord(value) && "path" in value ? { ...value, path: relative(value["path"]) } : value;

  return mapFields(fields, data, (field, value) => {
    if (field.kind !== "media" || field.accept !== "image") return value;
    return Array.isArray(value) ? value.map(one) : one(value);
  });
}

/**
 * The images of an entry's rich text whose files exist, each as Markdoc writes
 * it (`path`) and as a path from the entry's data file (`src`), which `image()`
 * resolves. `found` comes from the reference check of `@micacms/core`.
 */
export function richTextImageSources(
  found: ReadonlyArray<{ target: string; path: string }>,
  dataFile: string,
): Array<{ path: string; src: string }> {
  const folder = posix.dirname(dataFile);
  const sources = new Map<string, string>();
  for (const { target, path } of found) {
    const relative = posix.relative(folder, path);
    sources.set(target, relative.startsWith(".") ? relative : `./${relative}`);
  }
  return [...sources].map(([path, src]) => ({ path, src }));
}

/** The definitions of the blocks that the rich texts of a document permit, by name. */
export const textBlockDefinitions = (fields: FieldMap): Record<string, Block> =>
  Object.assign({}, ...Object.values(fields).map((field) => (field.kind === "richText" ? field.definitions : Object.assign({}, ...innerFields(field).map(textBlockDefinitions)))));

/**
 * The blocks in an entry's rich text: each tag as written (`source`), and its values with the image paths from the
 * entry's data file, which `image()` resolves. The check of the rich text reports a block that is not valid.
 */
export function richTextBlocks(fields: FieldMap, data: Record<string, unknown>, dataFile: string): Array<{ source: string; block: Record<string, unknown> }> {
  const found = new Map<string, Record<string, unknown>>();
  walkFields(fields, data, (field, text) => {
    if (field.kind !== "richText" || typeof text !== "string") return;
    for (const block of readTextBlocks(field, text).blocks) {
      const values = textBlockMedia(block, posix.dirname(dataFile));
      if (validateFields(block.fields, values).ok) found.set(block.source, { [BLOCK_KEY]: block.name, ...imagePathsFromEntry(block.fields, values, dataFile) });
    }
  });
  return [...found].map(([source, block]) => ({ source, block }));
}
