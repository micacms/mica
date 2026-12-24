/**
 * The links of a document, by one rule: relations, media fields, and the
 * images and links in its rich text. The reference check, the media uses, the
 * removal check, the Publish needs and `mica check` all read them here.
 */

import { isMediaPath } from "./layout.js";
import { isWebAddress, markdocImages, markdocTargets, moveMarkdocTargets, resolveMarkdocTarget } from "./rich-text.js";
import { mapTextBlocks, readTextBlocks, withoutTextBlocks } from "./text-blocks.js";
import type { FieldMap } from "./types.js";
import { isRecord, mapFields, walkFields } from "./walk.js";

/**
 * One link of a document, with the dotted path of its field. `path` is the
 * content path of a file, without the `/` that the content stores. An `image` in
 * rich text has a null `path` when it is not in the media library; a `link` in
 * rich text is one only when it is. `alt` is there only with a text.
 */
export type DocumentLink =
  | { kind: "relation"; field: string; collection: string; id: string }
  | { kind: "media"; field: string; path: string; alt?: string }
  | { kind: "image"; field: string; target: string; path: string | null; alt?: string }
  | { kind: "link"; field: string; target: string; path: string };

/** Every link of a document, nested fields included. */
export function documentLinks(fields: FieldMap, data: Record<string, unknown>): DocumentLink[] {
  const found: DocumentLink[] = [];
  walkFields(fields, data, (field, value, at) => {
    const here = at.join(".");
    if (field.kind === "relation" || field.kind === "media") {
      const many = Array.isArray(value) ? value : value == null ? [] : [value];
      many.forEach((item, index) => {
        const name = field.multiple ? `${here}.${index}` : here;
        // A media value is `{ path, alt }`. A file at a provider has no path, and is no link.
        const target = field.kind === "media" ? (isRecord(item) ? item["path"] : undefined) : item;
        if (typeof target !== "string" || target === "") return;
        found.push(field.kind === "relation" ? { kind: "relation", field: name, collection: field.collection, id: target } : { kind: "media", field: name, path: target.replace(/^\//, ""), ...altOf(isRecord(item) && item["alt"]) });
      });
    } else if (field.kind === "richText" && typeof value === "string") {
      const { blocks } = readTextBlocks(field, value);
      // A file that only the source of a tag names is in use too.
      found.push(...richTextLinks(withoutTextBlocks(value, blocks.filter((block) => !block.lossy)), here));
      for (const [index, block] of blocks.entries()) {
        for (const link of documentLinks(block.fields, block.values)) found.push({ ...link, field: `${here}.${index}.${link.field}` });
      }
    }
  });
  return found;
}

const altOf = (alt: unknown): { alt?: string } => (typeof alt === "string" && alt.trim() !== "" ? { alt } : {});

/**
 * The images and links of one rich-text value. A web address is none. Every
 * target counts as a link, also one in code: a file that the text names is in use.
 */
export function richTextLinks(text: string, field: string): DocumentLink[] {
  const images = markdocImages(text).filter(({ target }) => !isWebAddress(target));
  const found: DocumentLink[] = images.map(({ target, alt }) => ({ kind: "image", field, target, path: resolveMarkdocTarget(target), ...altOf(alt) }));
  const imageTargets = new Set(images.map(({ target }) => target));
  for (const target of markdocTargets(text)) {
    if (imageTargets.has(target)) continue;
    const path = resolveMarkdocTarget(target);
    if (path !== null) found.push({ kind: "link", field, target, path });
    // A tag can have the path as it is, also with a `#` or a `%`.
    if (isMediaPath(target) && target.slice(1) !== path) found.push({ kind: "link", field, target, path: target.slice(1) });
  }
  return found;
}

/**
 * The payload with every relation to `collection`/`from` pointing at `to`
 * instead, nested fields included: the links that follow an entry's new URL.
 * Returns null when nothing pointed at `from`.
 */
export function relinkReferences(
  fields: FieldMap,
  data: Record<string, unknown>,
  collection: string,
  from: string,
  to: string,
): Record<string, unknown> | null {
  let changed = false;
  const swap = (id: unknown) => (id === from ? ((changed = true), to) : id);
  const result = mapFields(fields, data, (field, value) => {
    if (field.kind === "richText" && typeof value === "string") {
      return mapTextBlocks(field, value, (block) => {
        const next = relinkReferences(block.fields, block.values, collection, from, to);
        if (next) changed = true;
        return next;
      });
    }
    if (field.kind !== "relation" || field.collection !== collection) return value;
    return Array.isArray(value) ? value.map(swap) : swap(value);
  });
  return changed ? result : null;
}

/**
 * The payload with the new paths of moved files, in media fields and in rich text. `moves` has the paths as a media
 * field holds them. A list that already has the new file does not get it a second time. Returns null when nothing used
 * one of the files.
 */
export function relinkMedia(fields: FieldMap, data: Record<string, unknown>, moves: ReadonlyMap<string, string>): Record<string, unknown> | null {
  let changed = false;
  const target = (item: unknown): string | undefined => (isRecord(item) && typeof item["path"] === "string" ? moves.get(item["path"]) : undefined);
  const swap = (item: unknown): unknown => {
    const to = target(item);
    if (to === undefined) return item;
    changed = true;
    return { ...(item as Record<string, unknown>), path: to };
  };
  const result = mapFields(fields, data, (field, value) => {
    if (field.kind === "richText" && typeof value === "string") {
      const next = moveMarkdocTargets(value, moves);
      if (next !== value) changed = true;
      return next;
    }
    if (field.kind !== "media") return value;
    if (!Array.isArray(value)) return swap(value);
    const there = new Set(value.flatMap((item) => (isRecord(item) && target(item) === undefined ? [item["path"]] : [])));
    return value.filter((item) => {
      const to = target(item);
      if (to === undefined) return true;
      if (there.has(to)) changed = true;
      return !there.has(to);
    }).map(swap);
  });
  return changed ? result : null;
}
