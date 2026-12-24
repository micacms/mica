/**
 * What a save does when an entry's ID changes: its files move to the new
 * folder, the order keeps its place, and on request the relations in other
 * documents follow the new ID. Its media stay where they are in the library.
 * The documents that use a moved media file follow in the same way.
 */

import {
  type Collection,
  declaresDocument,
  innerFields,
  DOCUMENT_EXTENSION,
  type DocumentLink,
  documentLinks,
  documentPath,
  entryDataPath,
  type FieldMap,
  INDEX_FILE,
  ORDER_FILE,
  readCollectionEntry,
  readSingleton,
  serializeEntry,
  type Singleton,
  type Site,
} from "@micacms/core/internal";

import type { ContentFiles, FileChange } from "../workspace/files.js";
import { scanSite, type Referrer, type ScanOptions } from "./links.js";

/** A document that links to an entry or a file, with what a relink needs. */
export interface LinkingDocument {
  referrer: Referrer;
  fields: FieldMap;
  folder: string;
  /** Reads the data again, so that a relink starts from what is on disk now. */
  read: () => Promise<Record<string, unknown> | null>;
}

/** Entries and settings pages with a link that `points` to the target. `readOnly` marks the ones this build cannot write. */
export async function linkingDocuments(
  site: Site,
  files: ContentFiles,
  readOnly: ReadonlyMap<string, string>,
  points: (link: DocumentLink) => boolean,
  options: ScanOptions = {},
): Promise<LinkingDocument[]> {
  const found: LinkingDocument[] = [];
  await scanSite(
    site,
    files,
    ({ referrer, def, data, folder }) => {
      if (!documentLinks(def.fields, data).some(points)) return;
      const key = referrer.kind === "entry" ? `collections.${referrer.collection}` : `singletons.${referrer.name}`;
      found.push({
        referrer: readOnly.has(key) ? { ...referrer, readOnly: true } : referrer,
        fields: def.fields,
        folder,
        read: () =>
          referrer.kind === "entry"
            ? readCollectionEntry(files, def as Collection, referrer.collection, referrer.id)
            : readSingleton(files, def as Singleton, referrer.name),
      });
    },
    options,
  );
  return found;
}

/** `linkingDocuments` for the relations that point at `collection`/`id`. */
export const referringDocuments = (site: Site, files: ContentFiles, readOnly: ReadonlyMap<string, string>, collection: string, id: string) =>
  linkingDocuments(site, files, readOnly, (link) => link.kind === "relation" && link.collection === collection && link.id === id, {
    where: (fields) => linksTo(fields, collection),
  });

/**
 * The files of each linking document with its new links, which `relink` gives
 * (null for no change), and the revision that each file had before the read: a
 * save in between makes the write refuse, not overwrite it. The data file
 * changes, and a rich text with such a link. A
 * read-only document is left alone. `documents`: how many of them change.
 */
export async function relinkedFiles(
  files: ContentFiles,
  linking: LinkingDocument[],
  relink: (fields: FieldMap, data: Record<string, unknown>) => Record<string, unknown> | null,
): Promise<{ changes: FileChange[]; revisions: Record<string, string | null>; documents: number }> {
  const changes: FileChange[] = [];
  let count = 0;
  const revisions: Record<string, string | null> = {};
  for (const found of linking) {
    if (found.referrer.readOnly) continue;
    const dataFile = `${found.folder}/${INDEX_FILE}`;
    const before = new Map<string, string | null>([[dataFile, await files.revision(dataFile)]]);
    for (const { name } of await files.list(found.folder)) {
      if (name.endsWith(DOCUMENT_EXTENSION)) before.set(`${found.folder}/${name}`, await files.revision(`${found.folder}/${name}`));
    }
    const current = await found.read();
    const next = current && relink(found.fields, current);
    if (!next) continue;
    count += 1;
    const stored = await storedData(files, found.folder);
    const serialize = (data: Record<string, unknown>) => serializeEntry(found.fields, data, stored);
    const old = serialize(current);
    const { data: contents, documents } = serialize(next);
    const changed = Object.entries(documents).filter(([name, text]) => text !== old.documents[name]);
    for (const [path, text] of [[dataFile, contents] as const, ...changed.map(([name, text]) => [`${found.folder}/${name}`, text] as const)]) {
      changes.push({ type: "write", path, contents: text });
      revisions[path] = before.get(path) ?? null;
    }
  }
  return { changes, revisions, documents: count };
}

/** The entry's `index.json` as it is now, whose undeclared keys a save keeps; empty without one. */
export async function storedData(files: ContentFiles, folder: string): Promise<Record<string, unknown>> {
  try {
    const value: unknown = JSON.parse((await files.read(`${folder}/${INDEX_FILE}`)) ?? "{}");
    return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    // Not JSON: the save replaces it, as before.
    return {};
  }
}

/** Whether a field map has a relation to `collection`, nested fields included. */
function linksTo(fields: FieldMap, collection: string): boolean {
  return Object.values(fields).some(
    (field) =>
      (field.kind === "relation" && field.collection === collection) ||
      innerFields(field).some((inner) => linksTo(inner, collection)),
  );
}

/**
 * The order file with a renamed ID in its old place, so the entry does not
 * drop to the end of the list.
 */
export async function renameInOrder(files: ContentFiles, name: string, from: string, to: string): Promise<FileChange | null> {
  const path = `${name}/${ORDER_FILE}`;
  const raw = await files.read(path);
  if (raw === null) return null;

  let listed: unknown;
  try {
    listed = JSON.parse(raw);
  } catch {
    // Reading the collection reports a malformed order file; a save need not.
    return null;
  }
  if (!Array.isArray(listed) || !listed.includes(from)) return null;

  const order = listed.map((id: unknown) => (id === from ? to : id));
  return { type: "write", path, contents: `${JSON.stringify(order, null, 2)}\n` };
}

/**
 * Copies the files of a renamed entry that the save does not write: the ones
 * that the model does not declare, such as data that the website generates. `data` is the `index.json` that the
 * save writes. The caller deletes the old folder.
 */
export async function moveFiles(
  files: ContentFiles,
  fields: FieldMap,
  data: Record<string, unknown>,
  from: string,
  to: string,
  changes: FileChange[],
): Promise<void> {
  const walk = async (dir: string): Promise<void> => {
    for (const item of await files.list(`${from}${dir}`)) {
      const relative = `${dir}/${item.name}`;
      if (item.type === "directory") {
        await walk(relative);
        continue;
      }
      // Written by the save from the data: `index.json`, and the rich text that the model declares.
      if (relative === `/${INDEX_FILE}`) continue;
      if (dir === "" && item.name.endsWith(DOCUMENT_EXTENSION) && declaresDocument(fields, documentPath(item.name), data)) continue;
      changes.push({ type: "copy", from: `${from}${relative}`, path: `${to}${relative}` });
    }
  };
  await walk("");
}
