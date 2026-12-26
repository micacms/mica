/**
 * The analysis of a pending change set: owners, groups, needs and problems. It
 * only reads content, so the runtime and the iPhone app use the same rules.
 */

import { entryTitle } from "./define.js";
import { entryDataPath } from "./layout.js";
import { duplicateLocalizedIds, localizedIdFields } from "./locale.js";
import { ownerOfPath, type PathOwner } from "./owner.js";
import { collectionIds, createReferenceCheck, ORDER_FILE, readCollectionEntry, readOrder, readSingleton } from "./read.js";
import { detectRenames, followRenamedLinks } from "./renames.js";
import { brokenByRemoval, labelEntry, linkNeeds } from "./site-links.js";
import type { ContentSource } from "./source.js";
import type { ContentChange } from "./staging.js";
import type { Collection, Site } from "./types.js";
import { type FieldIssue, validateFields } from "./validation.js";

/**
 * Where the change happened, in words an editor recognises: core's
 * `ownerOfPath`, and on an entry the ID before a pending rename, set on the
 * files of both IDs.
 */
export type ChangeOwner =
  | (Extract<PathOwner, { kind: "entry" }> & { renamedFrom?: string })
  | Exclude<PathOwner, { kind: "entry" }>;

export interface AnnotatedChange extends ContentChange {
  owner: ChangeOwner;
  /** The edit that the file belongs to, from `groupOf`: Publish and Discard never split one. */
  group: string;
  /**
   * The file's revision, null for a deletion. Publish sends it back, so a file
   * saved after the review is not published unseen.
   */
  revision?: string | null;
  /** When the file was last saved, for "changed 2 hours ago". Null for a deletion. */
  savedAt?: string | null;
  /**
   * New pending files that this document uses (a linked entry, an image), so
   * that it cannot be published without them. On the document's data file.
   */
  needs?: string[];
}

/** One thing that would make the staged result unpublishable. */
export interface StagingProblem {
  /** The file the problem is about, relative to the content root. */
  path: string;
  label: string;
  issues: FieldIssue[];
}

export interface StagingValidation {
  ok: boolean;
  problems: StagingProblem[];
}

/**
 * Annotates a change set with owners and validates the entries it touches, in
 * one read of the affected collections. Only changed documents are validated: a
 * broken entry committed earlier must not block an unrelated publication.
 */
export async function analyseChanges(
  model: Site,
  source: ContentSource,
  changes: ContentChange[],
  /** The repository's side. When given, renamed entries are detected. */
  published?: ContentSource,
  /** `validate: false` only groups the changes, for the review check of Publish and Discard. */
  options: { validate?: boolean } = {},
): Promise<{ changes: AnnotatedChange[]; validation: StagingValidation }> {
  const owners: ChangeOwner[] = changes.map((change) => ownerOfPath(model, change.path));

  const problems: StagingProblem[] = [];
  const titles = new Map<string, string>();
  /**
   * The changed entries, as the source has them; null for one the change set
   * removes. Only these are read: the rest of a collection is not opened (#76),
   * except for a collection with a localized `id()`, whose values must differ.
   */
  const entriesByCollection = new Map<string, Map<string, Record<string, unknown> | null>>();

  const ordersChanged = new Set<string>();
  for (const owner of owners) if (owner.kind === "order") ordersChanged.add(owner.collection);
  // A changed order file must still parse: the website's build reads it.
  await Promise.all(
    [...ordersChanged].map(async (name) => {
      try {
        await readOrder(source, name);
      } catch (error) {
        const def = model.collections[name]!;
        const path = (error as { path?: string }).path ?? `${name}/${ORDER_FILE}`;
        problems.push({ path, label: `${def.label}: order`, issues: [{ path: "", message: (error as Error).message }] });
      }
    }),
  );

  const idsToRead = new Map<string, Set<string>>();
  for (const owner of owners) {
    if (owner.kind !== "entry") continue;
    const ids = idsToRead.get(owner.collection) ?? new Set<string>();
    idsToRead.set(owner.collection, ids);
    ids.add(owner.id);
  }
  await Promise.all(
    [...idsToRead].flatMap(([name, ids]) => {
      const def = model.collections[name]!;
      const read = new Map<string, Record<string, unknown> | null>();
      entriesByCollection.set(name, read);
      return [...ids].map(async (id) => {
        try {
          const data = await readCollectionEntry(source, def, name, id);
          read.set(id, data);
          if (data) titles.set(`${name}/${id}`, entryTitle(def, data));
        } catch (error) {
          // An unreadable entry is a problem at the path it names.
          read.set(id, null);
          problems.push({
            path: (error as { path?: string }).path ?? entryDataPath(name, id),
            label: def.label,
            issues: [{ path: "", message: (error as Error).message }],
          });
        }
      });
    }),
  );
  // The reads ran in parallel; the problems come out in the same order every time.
  problems.sort((a, b) => a.path.localeCompare(b.path));

  if (published) {
    await detectRenames(model, published, source, changes, owners, entriesByCollection);
  }

  const created = new Set(changes.filter((change) => change.kind === "create").map((change) => change.path));
  const needsByPath = new Map<string, string[]>();
  const annotate = (): AnnotatedChange[] =>
    changes.map((change, index): AnnotatedChange => {
      const owner = owners[index]!;
      const needs = needsByPath.get(change.path);
      const extra = needs ? { needs } : {};
      const group = groupOf(owner, change.path);
      if (owner.kind === "entry") {
        const def = model.collections[owner.collection]!;
        return {
          ...change,
          ...extra,
          owner: { ...owner, label: labelEntry(def, owner.id, titles.get(`${owner.collection}/${owner.id}`)) },
          group,
        };
      }
      return { ...change, ...extra, owner, group };
    });
  if (options.validate === false) return { changes: annotate(), validation: { ok: true, problems: [] } };

  /** How to read each changed document as the website has it, by its data file. */
  const publishedOf = new Map<string, () => Promise<Record<string, unknown> | null>>();
  const addNeeds = (dataPath: string, fields: Collection["fields"], data: Record<string, unknown>): void => {
    const needed = linkNeeds(dataPath, fields, data, created);
    if (needed.length > 0) needsByPath.set(dataPath, needed);
  };

  const validated = new Set<string>();
  // Each linked entry is looked up by its data file: only the targets that a changed document names.
  const targets = createReferenceCheck(model, source);
  /**
   * The `index.json` of each entry of a collection with a localized `id()`, read once: its values must differ from
   * the changed entry's. A localized ID is never rich text, so the `.mdoc` files are not read.
   */
  const allEntries = new Map<string, Promise<Array<readonly [string, Record<string, unknown>]>>>();
  const entriesOf = (name: string) => {
    if (!allEntries.has(name)) {
      const read = async () => {
        const ids = await collectionIds(source, name);
        const found = await Promise.all(
          ids.map(async (id) => {
            const text = await source.read(entryDataPath(name, id)).catch(() => null);
            try {
              return [id, text === null ? null : (JSON.parse(text) as unknown)] as const;
            } catch {
              // A file that does not parse is a problem of its own entry.
              return [id, null] as const;
            }
          }),
        );
        return found.filter((item): item is readonly [string, Record<string, unknown>] => item[1] !== null && typeof item[1] === "object");
      };
      allEntries.set(name, read());
    }
    return allEntries.get(name)!;
  };
  const duplicates = async (name: string, def: Collection, id: string, data: Record<string, unknown>): Promise<FieldIssue[]> =>
    localizedIdFields(def.fields).length === 0 ? [] : duplicateLocalizedIds(model, def.fields, id, data, await entriesOf(name));

  for (const owner of owners) {
    if (owner.kind === "entry") {
      const key = `${owner.collection}/${owner.id}`;
      if (validated.has(key)) continue;
      validated.add(key);

      const def = model.collections[owner.collection]!;
      // Absent means the change set deletes this entry.
      const data = entriesByCollection.get(owner.collection)?.get(owner.id);
      if (!data) continue;

      const entryData = entryDataPath(owner.collection, owner.id);
      addNeeds(entryData, def.fields, data);
      if (published) {
        const { collection, id } = owner;
        publishedOf.set(entryData, () => readCollectionEntry(published, def, collection, id).catch(() => null));
      }
      const result = validateFields(def.fields, data);
      const issues = [
        ...(result.ok ? [] : result.issues),
        ...(await targets.issues(def.fields, data, { images: true })),
        ...(await duplicates(owner.collection, def, owner.id, data)),
      ];
      if (issues.length > 0) {
        problems.push({
          path: entryData,
          label: labelEntry(def, owner.id, titles.get(key)),
          issues,
        });
      }
    }

    if (owner.kind === "singleton" && !validated.has(`singleton:${owner.name}`)) {
      validated.add(`singleton:${owner.name}`);

      const def = model.singletons[owner.name]!;
      const dataFile = entryDataPath(owner.name);
      try {
        const data = await readSingleton(source, def, owner.name);
        if (data === null) continue;

        addNeeds(dataFile, def.fields, data);
        if (published) {
          const name = owner.name;
          publishedOf.set(dataFile, () => readSingleton(published, def, name).catch(() => null));
        }
        const result = validateFields(def.fields, data);
        const issues = [...(result.ok ? [] : result.issues), ...(await targets.issues(def.fields, data, { images: true }))];
        if (issues.length > 0) problems.push({ path: dataFile, label: def.label, issues });
      } catch (error) {
        problems.push({
          path: (error as { path?: string }).path ?? dataFile,
          label: def.label,
          issues: [{ path: "", message: (error as Error).message }],
        });
      }
    }
  }

  await followRenamedLinks(model, owners, needsByPath, publishedOf);

  problems.push(...(await brokenByRemoval(model, source, changes, owners, entriesByCollection, titles)));

  return {
    changes: annotate(),
    validation: { ok: problems.length === 0, problems },
  };
}

/**
 * The key that keeps the files of one piece of content together: an entry, a
 * singleton, an order, or one file. Publish, Discard, the Publish page and a
 * sync conflict use the same keys.
 */
export function groupOf(owner: ChangeOwner, path: string): string {
  if (owner.kind === "entry") return `entry:${owner.collection}/${owner.id}`;
  if (owner.kind === "singleton") return `singleton:${owner.name}`;
  if (owner.kind === "order") return `order:${owner.collection}`;
  return `file:${path}`;
}
