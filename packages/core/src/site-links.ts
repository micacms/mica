/**
 * The links between the documents of a site, by the one rule of core's
 * `documentLinks`: what uses a file, what a pending document needs, and what
 * a removal breaks.
 */

import type { ChangeOwner, StagingProblem } from "./changes.js";
import { entryTitle } from "./define.js";
import { entryDataPath, entryFolder } from "./layout.js";
import { documentLinks } from "./links.js";
import { readCollection, readReadableCollection, readSingleton } from "./read.js";
import type { ContentSource } from "./source.js";
import type { ContentChange } from "./staging.js";
import type { Collection, FieldMap, Singleton, Site } from "./types.js";

/** An entry or settings page that links to an entry or a file. `readOnly`: this build cannot change its links. */
export type Referrer =
  | { kind: "entry"; collection: string; id: string; title: string; readOnly?: true }
  | { kind: "singleton"; name: string; title: string; readOnly?: true };

/** A collection entry or a singleton, as a scan over the whole site reads it. */
export interface SiteDocument {
  referrer: Referrer;
  def: Collection | Singleton;
  data: Record<string, unknown>;
  /** The folder of its files. */
  folder: string;
}

export interface ScanOptions {
  /** Only the collections and singletons whose fields pass. */
  where?: (fields: FieldMap) => boolean;
  /** Called for a singleton that cannot be read, and for a collection with such an entry, whose other entries are visited. Without it, the error is thrown. */
  unreadable?: (def: Collection | Singleton) => void;
}

/** Calls `visit` for every entry and singleton of the site that `source` has. */
export async function scanSite(
  model: Site,
  source: ContentSource,
  visit: (document: SiteDocument) => void,
  options: ScanOptions = {},
): Promise<void> {
  const readable = async <T>(def: Collection | Singleton, read: () => Promise<T>): Promise<T | undefined> => {
    if (!options.unreadable) return read();
    try {
      return await read();
    } catch {
      options.unreadable(def);
      return undefined;
    }
  };

  for (const [name, def] of Object.entries(model.collections)) {
    if (options.where && !options.where(def.fields)) continue;
    const entries = await readable(def, async () => {
      if (!options.unreadable) return readCollection(source, def, name);
      const found = await readReadableCollection(source, def, name);
      if (found.unreadable.length > 0) options.unreadable(def);
      return found.entries;
    });
    for (const { id, data } of entries ?? []) {
      visit({ referrer: { kind: "entry", collection: name, id, title: entryTitle(def, data) }, def, data, folder: entryFolder(name, id) });
    }
  }
  for (const [name, def] of Object.entries(model.singletons)) {
    if (options.where && !options.where(def.fields)) continue;
    const data = await readable(def, () => readSingleton(source, def, name));
    if (data) visit({ referrer: { kind: "singleton", name, title: def.label }, def, data, folder: entryFolder(name) });
  }
}

export interface FileUses {
  /** What uses each file, by its path as a media field holds it. A file that nothing uses has no entry. */
  uses: Map<string, Set<Referrer>>;
  /** The different alternative texts of each file. */
  alts: Map<string, Set<string>>;
  /** The collections and settings that could not be read, where a use cannot be ruled out. */
  unreadable: string[];
}

/** Where the files are used: in a media field, or as an image or a link in rich text. One scan answers for all files. */
export async function fileUses(model: Site, source: ContentSource): Promise<FileUses> {
  const uses = new Map<string, Set<Referrer>>();
  const alts = new Map<string, Set<string>>();
  const unreadable: string[] = [];
  const add = <T>(map: Map<string, Set<T>>, path: string, value: T): void => {
    const values = map.get(path) ?? new Set<T>();
    map.set(path, values.add(value));
  };
  await scanSite(
    model,
    source,
    ({ referrer, def, data }) => {
      for (const link of documentLinks(def.fields, data)) {
        if (link.kind === "relation" || link.path === null) continue;
        add(uses, `/${link.path}`, referrer);
        if (link.kind !== "link" && link.alt) add(alts, `/${link.path}`, link.alt);
      }
    },
    { unreadable: (def) => unreadable.push(def.label) },
  );
  return { uses, alts, unreadable };
}

/**
 * The new pending files that the document of `dataPath` links to: a linked
 * entry, a media file, or an image or a file in its rich text. Publish takes
 * them along, so that the website never shows a dead link.
 */
export function linkNeeds(
  dataPath: string,
  fields: FieldMap,
  data: Record<string, unknown>,
  created: ReadonlySet<string>,
): string[] {
  const needed = new Set<string>();
  for (const link of documentLinks(fields, data)) {
    const path = link.kind === "relation" ? entryDataPath(link.collection, link.id) : link.path;
    if (path !== null && path !== dataPath && created.has(path)) needed.add(path);
  }
  return [...needed];
}

/**
 * Entries and files that the change set removes while another document still
 * links to them. Publishing them would break a link or an image on the site.
 */
export async function brokenByRemoval(
  model: Site,
  source: ContentSource,
  changes: ContentChange[],
  owners: ChangeOwner[],
  /** The changed entries as staged; null for a removed one. */
  entriesByCollection: Map<string, Map<string, Record<string, unknown> | null>>,
  titles: Map<string, string>,
): Promise<StagingProblem[]> {
  const removedEntries = new Map<string, { collection: string; id: string; renamedTo?: string }>();
  const removedFiles = new Set<string>();
  changes.forEach((change, index) => {
    const owner = owners[index]!;
    if (change.kind !== "delete") return;
    if (owner.kind === "entry") {
      // An ID change removes the old ID: links to it break as with a delete.
      const gone = owner.renamedFrom ?? owner.id;
      if (!entriesByCollection.get(owner.collection)?.get(gone)) {
        const renamedTo = owner.renamedFrom ? owner.id : undefined;
        removedEntries.set(`${owner.collection}/${gone}`, { collection: owner.collection, id: gone, ...(renamedTo ? { renamedTo } : {}) });
      }
    }
    // A media file can be a target; a cleared rich-text file or an order file cannot.
    if (!change.path.endsWith(".json") && !change.path.endsWith(".mdoc")) removedFiles.add(change.path);
  });
  if (removedEntries.size === 0 && removedFiles.size === 0) return [];

  const linkedFrom = new Map<string, string[]>();
  const note = (target: string, from: string) => linkedFrom.set(target, [...(linkedFrom.get(target) ?? []), from]);

  // Only a removal reads the whole site: what links to the removed entry or file can be anywhere.
  // An unreadable entry is reported where it is changed.
  await scanSite(
    model,
    source,
    ({ referrer, def, data }) => {
      const label = referrer.kind === "entry" ? labelEntry(def as Collection, referrer.id, referrer.title) : def.label;
      for (const link of documentLinks(def.fields, data)) {
        if (link.kind === "relation") {
          const target = `${link.collection}/${link.id}`;
          if (removedEntries.has(target)) note(target, label);
        } else if (link.path !== null && removedFiles.has(link.path)) {
          note(link.path, label);
        }
      }
    },
    { unreadable: () => {} },
  );

  const problems: StagingProblem[] = [];
  for (const [target, from] of linkedFrom) {
    const entry = removedEntries.get(target);
    const def = entry ? model.collections[entry.collection]! : null;
    const message = entry?.renamedTo
      ? `The ID changes from "${entry.id}" to "${entry.renamedTo}", and ${from.join(", ")} still link to "${entry.id}". Change those links first, or publish them together.`
      : `Still linked from ${from.join(", ")}. Remove those links first, or publish them together.`;
    problems.push({
      path: entry ? entryDataPath(entry.collection, entry.id) : target,
      label: entry && def ? labelEntry(def, entry.id, titles.get(target)) : target,
      issues: [{ path: "", message }],
    });
  }
  return problems;
}

/** An entry in words: "Project: House A". */
export function labelEntry(def: Collection, id: string, title: string | undefined): string {
  return `${def.labelSingular ?? def.label}: ${title ?? id}`;
}
