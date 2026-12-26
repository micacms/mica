/**
 * File changes and edits: the two units of the pending change set.
 *
 * A *file change* is one path that Publish writes or deletes — what the server
 * lists and what Publish and Discard act on. An *edit* is one thing an editor
 * recognises: an entry, a singleton, a collection's order, one media file.
 * One edit is often several file changes (an entry is `index.json` plus its
 * documents and the new media that only it uses; an ID change deletes one folder
 * and creates another).
 *
 * Everything an editor reads counts edits — never file changes.
 */

import type { CompareTarget, FileChange, StagingProblem } from "@/api";
import { listOf, t, type Text } from "@/lib/language";
import { inLanguage } from "@/lib/messages";

/** One thing an editor recognises in the pending change set. */
export interface Edit {
  key: string;
  label: string;
  link: { name: string; params?: Record<string, string> } | null;
  fileChanges: FileChange[];
  /** What a before/after comparison would compare — null where none applies. */
  target: CompareTarget | null;
  /** New, changed, or removed when it is published. An ID change is a change. */
  state: "new" | "changed" | "removed";
  /** The latest save of any of its files, null when every file is a deletion. */
  savedAt: string | null;
  /** Keys of the edits that this one uses and cannot be published without. */
  needs: string[];
}

/**
 * Groups file changes into edits, by the group the server named for each file: Publish never splits one. A new media
 * file that only one edit uses is a part of that edit: an editor adds a photo to an entry, not a file to the website.
 */
export function toEdits(fileChanges: FileChange[]): Edit[] {
  const byKey = new Map<string, Edit>();

  const users = new Map<string, Set<string>>();
  for (const change of fileChanges) for (const path of change.needs ?? []) users.set(path, (users.get(path) ?? new Set()).add(change.group));
  const groupOf = (change: FileChange): string => {
    const by = users.get(change.path);
    return change.owner.kind === "media" && by?.size === 1 ? [...by][0]! : change.group;
  };

  // The media last: another file of an edit gives it its name.
  for (const change of [...fileChanges].sort((a, b) => Number(a.owner.kind === "media") - Number(b.owner.kind === "media"))) {
    const owner = change.owner;
    const key = groupOf(change);

    let edit = byKey.get(key);
    if (!edit) {
      edit = {
        key,
        // A media file that no other edit takes is its own edit, so that it can be published or discarded alone.
        label: owner.kind === "media" ? `${inLanguage(owner.label)}: ${change.path.split("/").at(-1)}` : owner.kind === "order" ? inLanguage(owner.label) : owner.label,
        // A rename's edit can start with a deleted file of the old ID.
        link:
          owner.kind === "entry" && (change.kind !== "delete" || owner.renamedFrom)
            ? { name: "entry", params: { collection: owner.collection, id: owner.id } }
            : owner.kind === "singleton"
              ? { name: "singleton", params: { name: owner.name } }
              : owner.kind === "media"
                ? { name: "media" }
                : null,
        fileChanges: [],
        target:
          owner.kind === "entry"
            ? {
                kind: "entry",
                collection: owner.collection,
                id: owner.id,
                ...(owner.renamedFrom ? { from: owner.renamedFrom } : {}),
              }
            : owner.kind === "singleton"
              ? { kind: "singleton", name: owner.name }
              : owner.kind === "order"
                ? { kind: "order", collection: owner.collection }
                : null,
        state: "changed",
        savedAt: null,
        needs: [],
      };
      byKey.set(key, edit);
    }
    edit.fileChanges.push(change);
    if (change.savedAt && (!edit.savedAt || change.savedAt > edit.savedAt)) edit.savedAt = change.savedAt;
  }

  const editOf = new Map([...byKey.values()].flatMap((edit) => edit.fileChanges.map((change) => [change.path, edit.key] as const)));
  for (const edit of byKey.values()) {
    edit.state = stateOf(edit);
    const needed = edit.fileChanges.flatMap((change) => change.needs ?? []).map((path) => editOf.get(path));
    edit.needs = [...new Set(needed.filter((key): key is string => key !== undefined && key !== edit.key))];
  }
  return [...byKey.values()];
}

/** Whole-edit words: only creations is new, only deletions is removed. */
function stateOf(edit: Edit): Edit["state"] {
  // A photo that is new in an entry does not make the entry new.
  const own = edit.fileChanges.filter((change) => change.owner.kind !== "media");
  const kinds = new Set((own.length > 0 ? own : edit.fileChanges).map((change) => change.kind));
  if (edit.target?.kind === "entry" && edit.target.from) return "changed";
  if (kinds.size === 1 && kinds.has("create")) return "new";
  if (kinds.size === 1 && kinds.has("delete")) return "removed";
  return "changed";
}

/**
 * The problems that belong to each edit. A problem names the document's data
 * file, which may be unchanged while another file of the entry changed (a
 * cleared rich-text field deletes only its `.mdoc`), so an entry or singleton
 * also owns the problems under its own path.
 */
export function problemsByEdit(edits: Edit[], problems: StagingProblem[]): Map<string, StagingProblem[]> {
  const owns = (edit: Edit, path: string): boolean => {
    if (edit.fileChanges.some((change) => change.path === path)) return true;
    const base =
      edit.target?.kind === "entry"
        ? `${edit.target.collection}/${edit.target.id}`
        : edit.target?.kind === "singleton"
          ? edit.target.name
          : null;
    return base !== null && (path === base || path.startsWith(`${base}/`));
  };
  const result = new Map<string, StagingProblem[]>();
  for (const problem of problems) {
    const edit = edits.find((candidate) => owns(candidate, problem.path));
    if (edit) result.set(edit.key, [...(result.get(edit.key) ?? []), problem]);
  }
  return result;
}

/** A first summary of a publication, which the editor can change: "Update About us and Team". */
export function publishSummary(edits: Edit[]): string {
  if (edits.length === 0) return "";
  const states = new Set(edits.map((edit) => edit.state));
  const [first, second] = edits.map((edit) => edit.label);
  const names =
    edits.length === 1
      ? first!
      : edits.length === 2
        ? listOf([first!, second!])
        : t("{first}, {second} and {count} more", { first: first!, second: second!, count: edits.length - 2 });
  const only = states.size === 1 ? edits[0]!.state : "changed";
  const text: Text = only === "new" ? "Add {names}" : only === "removed" ? "Remove {names}" : "Update {names}";
  return t(text, { names }).slice(0, 500);
}

/**
 * What Publish and Discard send for the chosen edits: every file of each, at
 * the revision the editor saw. With `shown`, an edit with a comparison takes
 * its revisions from the comparison on the page, not from a newer change list;
 * a file that the comparison did not show goes as unseen, and the server
 * refuses it. Without `shown`, the change list's revisions go.
 */
/**
 * The revisions that the comparison of an edit gives `reviewedPaths`: its own
 * when it loaded; none yet (undefined), so that the list's revisions count;
 * an empty set after a failure, so that its files are refused as not seen.
 */
export function shownRevisions(
  item: { loading: boolean; comparison: { revisions: Record<string, string | null> } | null } | undefined,
): Record<string, string | null> | undefined {
  if (!item || item.loading) return undefined;
  return item.comparison?.revisions ?? {};
}

export function reviewedPaths(
  edits: Edit[],
  shown: (edit: Edit) => Record<string, string | null> | undefined = () => undefined,
): Record<string, string | null> {
  const UNSEEN = "";
  return Object.fromEntries(
    edits.flatMap((edit) => {
      const revisions = edit.target ? shown(edit) : undefined;
      return edit.fileChanges.map((change) => [
        change.path,
        // The comparison is of the document: the list has the revision of its new media.
        revisions && change.owner.kind !== "media" ? (change.path in revisions ? revisions[change.path]! : UNSEEN) : (change.revision ?? null),
      ]);
    }),
  );
}

/** The chosen edits plus everything they need, however deep. */
export function withNeeds(keys: Iterable<string>, edits: Edit[]): Set<string> {
  const byKey = new Map(edits.map((edit) => [edit.key, edit]));
  const result = new Set<string>();
  const add = (key: string): void => {
    if (result.has(key) || !byKey.has(key)) return;
    result.add(key);
    for (const needed of byKey.get(key)!.needs) add(needed);
  };
  for (const key of keys) add(key);
  return result;
}

/** The chosen edits without `key` and without every edit that needs it, however deep. */
export function withoutDependents(keys: Iterable<string>, key: string, edits: Edit[]): Set<string> {
  const result = new Set(keys);
  const remove = (gone: string): void => {
    if (!result.delete(gone)) return;
    for (const edit of edits) if (edit.needs.includes(gone)) remove(edit.key);
  };
  remove(key);
  return result;
}

/** Edits that cannot be published now: a problem of their own, or one in what they need. */
export function blockedEdits(edits: Edit[], problems: Map<string, unknown>): Set<string> {
  const blocked = new Set([...problems.keys()]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const edit of edits) {
      if (!blocked.has(edit.key) && edit.needs.some((key) => blocked.has(key))) {
        blocked.add(edit.key);
        grew = true;
      }
    }
  }
  return blocked;
}
