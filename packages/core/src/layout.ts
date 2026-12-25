/**
 * How a collection entry or a singleton is laid out in the repository: a
 * folder with `index.json` and its rich text. The files that fields use are in
 * one media library.
 *
 *   projects/                       collection
 *   └── buchholzstrasse/            entry
 *       ├── index.json              structured fields
 *       └── description.mdoc        one rich-text field
 *
 *   site/                           singleton
 *   └── index.json
 *
 *   media/                          media library
 *   └── projects/buchholzstrasse/   what was uploaded from this entry
 *       └── exterior.jpg
 */

import { contentPath } from "./source.js";
import type { FieldMap } from "./types.js";
import { isRecord, rowFields } from "./walk.js";

export class FormatError extends Error {
  override name = "FormatError";
}

/** File name holding the structured fields of an entry. */
export const INDEX_FILE = "index.json";

/** The folder of the media library, at the content root. */
export const MEDIA_DIR = "media";

/** Whether a value is the path of a file in the media library, `/media/projects/house.jpg`: the one form that content stores. */
export function isMediaPath(value: string): boolean {
  if (!value.startsWith(`/${MEDIA_DIR}/`)) return false;
  try {
    return contentPath(value) === value.slice(1);
  } catch {
    return false;
  }
}

/** Extension of a rich-text sidecar. */
export const DOCUMENT_EXTENSION = ".mdoc";

/* ------------------------------------------------------------------ *
 * Paths
 * ------------------------------------------------------------------ */

/** A path segment: a field key, the key of a row or a block, or its index in the data. */
export type PathSegment = string | number;

/**
 * The sidecar file name for one rich-text field.
 *
 * Dotted rather than nested, so every file of an entry sits directly beside its
 * `index.json`: `body.mdoc`, `sections.k3f9a2.body.mdoc`. Field keys are validated as
 * lowerCamelCase by `defineSite`, so a segment can never introduce a separator
 * or escape the entry directory.
 */
export function documentName(path: readonly PathSegment[]): string {
  if (path.length === 0) throw new FormatError("A rich-text field must have a path.");
  return `${path.join(".")}${DOCUMENT_EXTENSION}`;
}

/** The reverse of `documentName`, for reading a directory back. */
export function documentPath(name: string): string[] {
  if (!name.endsWith(DOCUMENT_EXTENSION)) {
    throw new FormatError(`"${name}" is not a rich-text document.`);
  }
  return name.slice(0, -DOCUMENT_EXTENSION.length).split(".");
}

/**
 * Whether the model declares a sidecar's path: it leads, through objects and
 * repeater rows, to a rich-text field. A save deletes such a file when the field
 * is empty or its row is gone, and keeps any other `.mdoc` file (#217). `data` is
 * the entry's `index.json`: only there is the name of an item's block. The files
 * of an item whose block the field does not permit stay, as the item does.
 */
export function declaresDocument(fields: FieldMap, path: readonly string[], data: Record<string, unknown>): boolean {
  const [head = "", ...rest] = path;
  const field = fields[head];
  if (!field) return false;
  if (rest.length === 0) return field.kind === "richText";
  const value = data[head];
  if (field.kind === "object") return declaresDocument(field.fields, rest, isRecord(value) ? value : {});
  // A repeater holds no blocks, so its rows are not needed.
  if (field.kind === "repeater") return rest.length > 1 && declaresDocument(field.fields, rest.slice(1), {});
  if (field.kind === "blocks" && rest.length > 1) {
    const item = Array.isArray(value) ? value.find((one) => isRecord(one) && one["_key"] === rest[0]) : undefined;
    // Without its item, a file belongs to nothing any more.
    if (!isRecord(item)) return true;
    const inner = rowFields(field, item);
    return inner !== null && declaresDocument(inner, rest.slice(1), item);
  }
  return false;
}

/** The folder of a collection entry, or of a singleton without `id`: `team/anna-vogt`, `site`. */
export function entryFolder(name: string, id?: string): string {
  return id === undefined ? name : `${name}/${id}`;
}

/** The file with the structured fields of a collection entry or a singleton. */
export function entryDataPath(name: string, id?: string): string {
  return `${entryFolder(name, id)}/${INDEX_FILE}`;
}

/** The folder for uploads from an entry or a singleton. Without an ID yet, an entry's uploads go into the collection's folder. */
export function uploadFolder(name: string, id?: string): string {
  return `${MEDIA_DIR}/${entryFolder(name, id)}`;
}

/**
 * The folder for a new file when nobody chose one. `own` is the `uploadFolder` of the form: it counts only when the
 * library, with the files `paths`, has a folder for this collection or singleton. Else the file goes into the library itself.
 */
export function folderForUpload(paths: readonly string[], own?: string): string {
  const section = own?.split("/")[1];
  return own && section && paths.some((path) => path.startsWith(`/${MEDIA_DIR}/${section}/`)) ? own : MEDIA_DIR;
}

/** Every file of an entry that Mica writes, keyed by path relative to the content root. */
export function entryFiles(
  folder: string,
  serialized: { data: string; documents: Record<string, string> },
): Record<string, string> {
  const files: Record<string, string> = { [`${folder}/${INDEX_FILE}`]: serialized.data };
  for (const [name, contents] of Object.entries(serialized.documents)) files[`${folder}/${name}`] = contents;
  return files;
}
