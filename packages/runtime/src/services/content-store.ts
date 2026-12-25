/**
 * Collections and singletons over the working tree's files: validation, IDs,
 * entry files and `_order.json`. An entry is its ID and path, Git keeps the
 * history, a save is a draft, and only Publish makes a commit.
 */

import { createHash } from "node:crypto";

import {
  type Collection,
  collectionIds,
  type ContentEntry,
  ContentPathError,
  declaresDocument,
  documentLinks,
  defaultValues,
  DOCUMENT_EXTENSION,
  documentPath,
  type DocumentLink,
  entryDataPath,
  entryFiles,
  entryFolder,
  entryTitle,
  createReferenceCheck,
  type FieldIssue,
  type FieldMap,
  INDEX_FILE,
  isValidId,
  ORDER_FILE,
  otherTags,
  readCollection,
  readReadableCollection,
  readCollectionEntry,
  readSingleton,
  relinkMedia,
  relinkReferences,
  resolveIdField,
  resolveTitleField,
  singleValue,
  type SerializedEntry,
  serializeEntry,
  type Singleton,
  type Site,
  type UnreadableEntry,
  toId,
  validateFields,
  walkFields,
} from "@micacms/core/internal";

import { ConflictError, FilesError, type ContentFiles, type FileChange } from "../workspace/files.js";
import { fileUses, type FileUses, type Referrer } from "./links.js";
import { linkingDocuments, moveFiles, referringDocuments, relinkedFiles, renameInOrder, storedData } from "./id-change.js";

class ContentError extends FilesError {
  override name = "ContentError";
}

/** A collection or singleton that the model does not have. */
export class UnknownContentError extends ContentError {
  override name = "UnknownContentError";
}

/** A write to a collection or singleton that this build of Mica cannot interpret. */
export class ReadOnlyError extends ContentError {
  override name = "ReadOnlyError";
}

export class ValidationError extends ContentError {
  override name = "ValidationError";
  constructor(
    message: string,
    readonly issues: FieldIssue[],
  ) {
    super(message);
  }
}

/** The `index.json` that a save writes, as data. */
const writtenData = (serialized: SerializedEntry): Record<string, unknown> => JSON.parse(serialized.data) as Record<string, unknown>;

export interface SaveEntryInput {
  data: Record<string, unknown>;
  /** The entry being replaced. Absent when creating. */
  id?: string;
  /** The revision `id` had when the editor opened it. Absent writes unconditionally. */
  expectedRevision?: string | null;
  /** On an ID change: point the relations in other entries and settings at the new ID, in the same write. */
  updateLinks?: boolean;
}

export type { Referrer } from "./links.js";

export interface SavedEntry {
  id: string;
  title: string;
  /** The entry's revision after this save, for the next save. A file revision, not a commit. */
  revision: string;
  /** True when the save moved the entry's files. */
  renamed: boolean;
  /** How many other entries and settings pages now link to the new ID. */
  relinked: number;
}

/** `readOnly` comes from `readOnlyParts`: its collections and singletons are read, never written. */
export function createContentStore(site: Site, workspace: ContentFiles, readOnly: ReadonlyMap<string, string> = new Map()) {
  const requireCollection = (name: string): Collection => {
    // `hasOwn`: a name such as `constructor` is not a collection.
    const def = Object.hasOwn(site.collections, name) ? site.collections[name] : undefined;
    if (!def) throw new UnknownContentError(`Unknown collection "${name}".`);
    return def;
  };

  const requireSingleton = (name: string): Singleton => {
    const def = Object.hasOwn(site.singletons, name) ? site.singletons[name] : undefined;
    if (!def) throw new UnknownContentError(`Unknown singleton "${name}".`);
    return def;
  };

  /** An existing entry's ID: one folder name. `a%2Fb` from a route parameter would name two. */
  const existingId = (collectionName: string, id: string): string => {
    if (!isValidId(id)) throw new ContentPathError(`"${id}" is not an entry of "${collectionName}".`);
    return id;
  };

  const writable = <T>(def: T, key: string): T => {
    const reason = readOnly.get(key);
    if (reason) throw new ReadOnlyError(reason);
    return def;
  };

  const validate = (
    def: Collection | Singleton,
    data: unknown,
    what: string,
  ): Record<string, unknown> => {
    // Save keeps a half-finished entry; Publish checks `required` (docs/adr/0006-one-shared-change-set-and-publish-a-selection.md).
    const result = validateFields(def.fields, data, { enforceRequired: false });
    if (!result.ok) {
      throw new ValidationError(
        `${what} cannot be saved until these fields are correct.`,
        result.issues,
      );
    }
    return result.data as Record<string, unknown>;
  };

  /** A field that this build does not know can use a file. */
  const refuseUnknownUses = (): void => {
    const [reason] = readOnly.values();
    if (reason) throw new ReadOnlyError(`Mica cannot tell whether these files are used. ${reason}`);
  };
  const refuseUnreadable = (labels: string[]): never => {
    throw new ReadOnlyError(`Mica cannot read ${labels.join(", ")}, so it cannot tell whether these files are used.`);
  };

  /**
   * Deletes for the `.mdoc` files that the model declares and the save does not
   * write, so a cleared rich-text field does not come back on the next read. A
   * file that the model does not declare stays (#217). Media stays: an
   * unreferenced upload is not garbage.
   */
  const staleDocuments = async (fields: FieldMap, base: string, serialized: SerializedEntry): Promise<FileChange[]> => {
    const changes: FileChange[] = [];
    const data = writtenData(serialized);

    for (const item of await workspace.list(base)) {
      if (item.type !== "file" || !item.name.endsWith(DOCUMENT_EXTENSION) || Object.hasOwn(serialized.documents, item.name)) continue;
      if (!declaresDocument(fields, documentPath(item.name), data)) continue;
      changes.push({ type: "delete", path: `${base}/${item.name}` });
    }

    return changes;
  };

  /**
   * The entry's revision after a write. Throws when the entry is absent,
   * because an empty token could never match.
   */
  const revisionAfterWrite = async (folder: string, files: ContentFiles): Promise<string> => {
    const revision = await documentRevision(folder, files);
    if (revision === null) {
      throw new ContentError(`Saved, but "${folder}/${INDEX_FILE}" is not in the repository afterwards.`);
    }
    return revision;
  };

  /**
   * The revision of a whole entry: every file of its folder. A change to any
   * one of them makes the next save a conflict, not an overwrite.
   */
  const documentRevision = async (folder: string, files: ContentFiles = workspace): Promise<string | null> =>
    hashFiles(folder, await documentFiles(folder, files));

  /** The hash of an entry's files. Data of the website beside them is not content: a change to it while the form is open is no conflict. */
  const hashFiles = (folder: string, files: Map<string, string> | null): string | null => {
    if (files === null) return null;
    const parts = [...files].filter(([path]) => path === `${folder}/${INDEX_FILE}` || path.endsWith(DOCUMENT_EXTENSION)).map(([path, revision]) => `${path}\u0000${revision}`);
    return createHash("sha256").update(parts.sort().join("\n")).digest("hex").slice(0, 16);
  };

  /** Every file of an entry's folder with its revision, or null when it has no data file. */
  const documentFiles = async (folder: string, source: ContentFiles = workspace): Promise<Map<string, string> | null> => {
    const dataFile = `${folder}/${INDEX_FILE}`;
    const data = await source.revision(dataFile);
    if (data === null) return null;
    const found = new Map([[dataFile, data]]);
    const walk = async (dir: string): Promise<void> => {
      for (const item of await source.list(dir)) {
        const child = `${dir}/${item.name}`;
        if (item.type === "directory") await walk(child);
        else found.set(child, (await source.revision(child)) ?? "");
      }
    };
    await walk(folder);
    return found;
  };

  /**
   * Refuses when the entry changed since the editor read `expected`, and
   * returns every file's revision for `apply`, which checks them all again
   * under the write lock.
   */
  const expectDocument = async (
    expected: string | null | undefined,
    folder: string,
  ): Promise<Record<string, string | null> | undefined> => {
    if (expected === undefined) return undefined;
    const dataFile = `${folder}/${INDEX_FILE}`;
    const files = await documentFiles(folder);
    if (hashFiles(folder, files) !== expected) {
      throw new ConflictError("This content changed after you opened it. Reload to see the current version.", [dataFile]);
    }
    return files === null ? { [dataFile]: null } : Object.fromEntries(files);
  };

  /** Whether an entry has this ID: its data file exists. A folder with only uploads is not one. */
  const entryExists = async (name: string, id: string): Promise<boolean> =>
    (await workspace.stat(entryDataPath(name, id))) !== null;

  /** The first free ID from `base` (`base`, `base-2`, …), checking candidates rather than reading the collection. */
  const freeId = async (name: string, base: string, except?: string): Promise<string> => {
    for (let suffix = 1; ; suffix++) {
      const candidate = suffix === 1 ? base : `${base}-${suffix}`;
      if (candidate === except || !(await entryExists(name, candidate))) return candidate;
    }
  };

  return {
    async list(collectionName: string): Promise<ContentEntry[]> {
      return readCollection(workspace, requireCollection(collectionName), collectionName);
    },

    /** The entries that can be read, and the files of those that cannot: for the editor's list. */
    async listReadable(collectionName: string): Promise<{ entries: ContentEntry[]; unreadable: UnreadableEntry[] }> {
      return readReadableCollection(workspace, requireCollection(collectionName), collectionName);
    },

    /** How many entries a collection has, from one directory listing: for counts, not for lists. */
    async count(collectionName: string): Promise<number> {
      requireCollection(collectionName);
      const names = await collectionIds(workspace, collectionName);
      const exists = await Promise.all(names.map((id) => entryExists(collectionName, id)));
      return exists.filter(Boolean).length;
    },

    /** One entry, without opening the rest of its collection. */
    async get(collectionName: string, id: string): Promise<Omit<ContentEntry, "position"> | null> {
      const def = requireCollection(collectionName);
      // A file system that ignores case would otherwise open `News-42` as `news-42`.
      if (!isValidId(id)) return null;
      const data = await readCollectionEntry(workspace, def, collectionName, id);
      return data ? { id, data } : null;
    },

    /** The revision an editor must send back with a save of this entry. */
    async revisionOf(collectionName: string, id: string): Promise<string | null> {
      requireCollection(collectionName);
      return documentRevision(entryFolder(collectionName, id));
    },

    /** The revision an editor must send back with a save of this singleton. */
    async revisionOfSingleton(name: string): Promise<string | null> {
      requireSingleton(name);
      return documentRevision(entryFolder(name));
    },

    async getSingleton(name: string): Promise<Record<string, unknown>> {
      const def = requireSingleton(name);
      const data = await readSingleton(workspace, def, name);
      // A singleton with no file yet opens as a new one: an empty form with its defaults, not a 404.
      return data ?? defaultValues(def.fields);
    },

    async save(collectionName: string, input: SaveEntryInput): Promise<SavedEntry> {
      const def = writable(requireCollection(collectionName), `collections.${collectionName}`);
      if (input.id !== undefined) existingId(collectionName, input.id);
      const data = validate(def, input.data, "This entry");

      const idKey = resolveIdField(def)!;
      const requested = pickId(def, data, input.id);
      const id =
        requested === input.id
          ? requested
          : await freeId(collectionName, requested, input.id);

      data[idKey] = id;
      const base = entryFolder(collectionName, id);
      // An entry that links to itself follows its own new ID.
      const own = previousLinks(input, id) ? relinkReferences(def.fields, data, collectionName, input.id!, id) : null;
      if (own) Object.assign(data, own);

      const previousBase = input.id && input.id !== id ? entryFolder(collectionName, input.id) : null;

      const serialized = serializeEntry(def.fields, data, await storedData(workspace, previousBase ?? base));
      const files = entryFiles(base, serialized);

      const changes: FileChange[] = Object.entries(files).map(([path, contents]) => ({
        type: "write",
        path,
        contents,
      }));

      if (previousBase) {
        // The copies first: they read from the old folder.
        await moveFiles(workspace, def.fields, writtenData(serialized), previousBase, base, changes);
        changes.push({ type: "deleteTree", path: previousBase });
        const order = await renameInOrder(workspace, collectionName, input.id!, id);
        if (order) changes.push(order);
      } else {
        changes.push(...(await staleDocuments(def.fields, base, serialized)));
      }

      // The other documents that link here follow too; the entry itself followed above.
      const referrerRevisions: Record<string, string | null> = {};
      let relinked = 0;
      if (previousLinks(input, id)) {
        const linking = (await referringDocuments(site, workspace, readOnly, collectionName, input.id!)).filter(
          ({ referrer }) => !(referrer.kind === "entry" && referrer.collection === collectionName && referrer.id === input.id),
        );
        const relinks = await relinkedFiles(workspace, linking, (fields, value) => relinkReferences(fields, value, collectionName, input.id!, id));
        changes.push(...relinks.changes);
        Object.assign(referrerRevisions, relinks.revisions);
        relinked = relinks.documents;
      }

      const title = entryTitle(def, data);
      const expected = await expectDocument(input.expectedRevision, previousBase ?? base);
      let revision: string;
      try {
        revision = await workspace.apply(
          { changes, expect: relinked > 0 ? { ...expected, ...referrerRevisions } : expected },
          (files) => revisionAfterWrite(base, files),
        );
      } catch (error) {
        if (error instanceof ConflictError && error.paths.some((path) => path in referrerRevisions)) {
          throw new ConflictError("An entry or page that links here changed while you saved. Save again.", error.paths);
        }
        throw error;
      }

      return { id, title, revision, renamed: previousBase !== null, relinked };
    },

    /** What Publish refuses in a saved document, and the tags in its texts that only the website can know. */
    async review(def: Collection | Singleton, data: Record<string, unknown>): Promise<{ problems: FieldIssue[]; warnings: FieldIssue[] }> {
      const result = validateFields(def.fields, data);
      const problems = [...(result.ok ? [] : result.issues), ...(await createReferenceCheck(site, workspace).issues(def.fields, data, { images: true }))];
      const warnings: FieldIssue[] = [];
      walkFields(def.fields, data, (field, value, at) => {
        if (field.kind !== "richText" || typeof value !== "string") return;
        for (const tag of otherTags(field, value)) {
          warnings.push({ path: at.join("."), message: `"${tag}" is not a block of this field. The website shows nothing for it, unless it declares a Markdoc tag with this name.` });
        }
      });
      return { problems, warnings };
    },

    async remove(
      collectionName: string,
      id: string,
      options: { expectedRevision?: string | null } = {},
    ): Promise<void> {
      writable(requireCollection(collectionName), `collections.${collectionName}`);
      // One path segment: an empty ID or `a/b` would delete more than one entry.
      existingId(collectionName, id);
      const base = entryFolder(collectionName, id);

      await workspace.apply({
        changes: [{ type: "deleteTree", path: base }],
        expect: await expectDocument(options.expectedRevision, base),
      });
    },

    async saveSingleton(
      name: string,
      payload: unknown,
      options: { expectedRevision?: string | null } = {},
    ): Promise<{ revision: string }> {
      const def = writable(requireSingleton(name), `singletons.${name}`);
      const data = validate(def, payload, `The "${def.label}" settings`);

      const base = entryFolder(name);
      const serialized = serializeEntry(def.fields, data, await storedData(workspace, base));

      const changes: FileChange[] = Object.entries(entryFiles(base, serialized)).map(
        ([path, contents]) => ({ type: "write", path, contents }),
      );
      changes.push(...(await staleDocuments(def.fields, base, serialized)));

      const expect = await expectDocument(options.expectedRevision, base);
      return { revision: await workspace.apply({ changes, expect }, (files) => revisionAfterWrite(base, files)) };
    },

    /** The revision of a collection's order file, or null without one. */
    async orderRevision(collectionName: string): Promise<string | null> {
      requireCollection(collectionName);
      return workspace.revision(`${collectionName}/${ORDER_FILE}`);
    },

    /** Writes the order. `expectedRevision` is the order the editor saw: a colleague's move in between is a conflict. */
    async reorder(collectionName: string, ids: string[], expectedRevision: string | null): Promise<string> {
      const def = writable(requireCollection(collectionName), `collections.${collectionName}`);
      if (!def.sortable) {
        throw new ContentError(`The "${def.label}" collection is not manually sortable.`);
      }

      const path = `${collectionName}/${ORDER_FILE}`;
      try {
        const written = await workspace.apply(
          {
            changes: [{ type: "write", path, contents: `${JSON.stringify(ids, null, 2)}\n` }],
            expect: { [path]: expectedRevision },
          },
          (files) => files.revision(path),
        );
        return written!;
      } catch (error) {
        if (error instanceof ConflictError) {
          throw new ConflictError("Someone changed this order after you opened it. Reload to see the current order.", [path]);
        }
        throw error;
      }
    },

    requireCollection,
    requireSingleton,

    /** The ID the server would assign, so that the ID in the editor's form matches it. */
    async suggestId(collectionName: string, source: string, except?: string): Promise<string> {
      requireCollection(collectionName);
      return freeId(collectionName, toId(source), except);
    },

    /** Where each media file is used: in a media field, or as an image or a link in rich text. */
    async mediaUses(): Promise<FileUses> {
      const found = await fileUses(site, workspace);
      // A field that this build does not know can use a file too.
      const partly = [...readOnly.keys()].map((key) => {
        const [group, name] = key.split(".") as [string, string];
        return (group === "singletons" ? site.singletons[name] : site.collections[name])?.label ?? name;
      });
      return { ...found, unreadable: [...new Set([...found.unreadable, ...partly])] };
    },

    /** `mediaUses` for a change of the files. It refuses when a use can be missing. */
    async knownMediaUses(): Promise<FileUses> {
      refuseUnknownUses();
      const found = await fileUses(site, workspace);
      if (found.unreadable.length > 0) refuseUnreadable(found.unreadable);
      return found;
    },

    /**
     * The changes that give each document the new paths of moved media files, and the revisions they are based on. The
     * caller writes them with the move.
     */
    async relinkMedia(moves: ReadonlyMap<string, string>): Promise<{ changes: FileChange[]; expect: Record<string, string | null>; documents: number }> {
      refuseUnknownUses();
      const unreadable: string[] = [];
      const uses = (link: DocumentLink) => link.kind !== "relation" && link.path !== null && moves.has(`/${link.path}`);
      const linking = await linkingDocuments(site, workspace, readOnly, uses, { unreadable: (def) => unreadable.push(def.label) });
      if (unreadable.length > 0) refuseUnreadable(unreadable);
      const { changes, revisions, documents } = await relinkedFiles(workspace, linking, (fields, data) => {
        const next = relinkMedia(fields, data, moves);
        // A form of a path that Mica finds and cannot write: a move would break it.
        if (documentLinks(fields, next ?? data).some(uses)) throw new ContentError("Mica cannot change the path of this file in each text that uses it. Change the text first.");
        return next;
      });
      return { changes, expect: revisions, documents };
    },

    /** Entries and settings pages that link to `id`: the warning before a delete or an ID change. */
    async findReferences(collectionName: string, id: string): Promise<Referrer[]> {
      requireCollection(collectionName);
      existingId(collectionName, id);
      return (await referringDocuments(site, workspace, readOnly, collectionName, id)).map((found) => found.referrer);
    },
  };
}

export type ContentStore = ReturnType<typeof createContentStore>;

/** Whether a save is an ID change whose links should follow. */
function previousLinks(input: SaveEntryInput, id: string): boolean {
  return input.updateLinks === true && input.id !== undefined && input.id !== id;
}

/** The ID from the payload's ID field, or one derived from the title. */
function pickId(
  def: Collection,
  data: Record<string, unknown>,
  current: string | undefined,
): string {
  const idKey = resolveIdField(def)!;
  const fromData = data[idKey];

  // Not `entryTitle`, whose "Untitled" would give every entry without a title the same ID.
  const titleKey = resolveTitleField(def);
  const title = titleKey ? singleValue(def.fields[titleKey], data[titleKey]) : undefined;
  const candidate =
    (typeof fromData === "string" && fromData.trim()) || (typeof title === "string" ? toId(title.trim()) : "");

  if (!candidate) {
    throw new ContentError("An entry needs a title or an ID before it can be saved.");
  }

  const normalised = isValidId(candidate) ? candidate : toId(candidate);
  if (!normalised) {
    throw new ContentError(`"${candidate}" cannot be turned into an ID. Use letters and numbers.`);
  }

  return normalised === current ? current : normalised;
}
