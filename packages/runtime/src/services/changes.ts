/** The staging API types, and small helpers for a pending change set. Core's `analyseChanges` finds its groups, needs and problems. */

import type { AnnotatedChange, ChangeOwner, FieldIssue, PublishResult, StagingProblem, StagingValidation } from "@micacms/core/internal";

import type { Author } from "../workspace/files.js";
import type { SyncStatus, VolumeSpace } from "../workspace/policy.js";
import type { DetachedHead, UnpushedCommits } from "../workspace/tree.js";

export interface StagingStatus {
  /** Whose working tree it is. The UI wording changes with it. */
  owner: "developer" | "managed";
  publish: { enabled: boolean; reason?: string };
  /** The commit the pending changes sit on. */
  head: string | null;
  /** The branch a publication lands on, where the workspace knows it. */
  branch: string | null;
  /**
   * Commits that no remote has, in the developer's checkout: Mica's waits for a
   * retry, another one blocks Publish. Null for a clone that Mica keeps, or
   * without a remote.
   */
  unpushed: UnpushedCommits | null;
  /**
   * The developer's checkout on no branch, as a submodule usually is: Publish
   * waits until the developer runs `command`. Null otherwise.
   */
  detached: DetachedHead | null;
  changes: AnnotatedChange[];
  /** Content files and folders (`…/`) that `.gitignore` hides: saved, and never published. */
  ignored: string[];
  validation: StagingValidation;
  /** Where a clone that Mica keeps stands against its remote. Null for the developer's checkout. */
  sync: SyncStatus | null;
}

export interface PublishInput {
  /** Subject line of the commit. */
  message: string;
  /**
   * The reviewed paths, with the revision each had in the review. Only these
   * are published; a file saved again since, or another file of the same entry,
   * makes Publish refuse.
   */
  paths: Record<string, string | null>;
  author?: Author;
  /** Who published, for the log. */
  editor?: string;
}

/** What the System page shows about the repository. */
export interface RepositoryInfo {
  owner: "developer" | "managed";
  branch: string | null;
  head: string | null;
  /** The remote, for a clone that Mica keeps. */
  url: string | null;
  /** The data volume of a clone that Mica keeps. */
  volume: VolumeSpace | null;
  sync: SyncStatus | null;
}

export interface ContentStagingService {
  status(): Promise<StagingStatus>;
  publish(input: PublishInput): Promise<PublishResult>;
  /**
   * Restores the reviewed paths, each with the revision the editor saw, under
   * the same check as Publish. `editor` names who discarded, for the log.
   */
  discard(paths: Record<string, string | null>, editor?: string): Promise<{ discarded: string[] }>;
  /** Retries the push after `committed-pending-push`. */
  push(): Promise<PublishResult>;
  /**
   * A document before and after a pending change. `origin` compares against the
   * website's version, not the last commit.
   */
  compare(target: CompareTarget, against?: "head" | "origin"): Promise<Comparison>;
  /** `compare` for many documents at once, in their order, with one view of the pending files. Each one succeeds or fails alone. */
  compareMany(targets: CompareTarget[], against?: "head" | "origin"): Promise<PromiseSettledResult<Comparison>[]>;
  /** Brings a clone that Mica keeps up to date now. Refused for the developer's checkout. */
  sync(): Promise<void>;
  resolve(group: string, choice: "mine" | "website", editor?: string): Promise<void>;
  repository(): Promise<RepositoryInfo>;
  /** When the published content changed last, as an ISO date; null when the history does not say it. */
  lastChange(): Promise<string | null>;
}

/** What to compare on the Publish page. */
export type CompareTarget =
  /** `from` names the published ID of a renamed entry. */
  | { kind: "entry"; collection: string; id: string; from?: string }
  | { kind: "singleton"; name: string }
  | { kind: "order"; collection: string };

/**
 * Raw field data on both sides of a pending change. The editor renders the
 * comparison from the model.
 */
export interface Comparison {
  /** As the repository has it — null when the change creates the document. */
  before: Record<string, unknown> | null;
  /** As staged for publication — null when the change deletes it. */
  after: Record<string, unknown> | null;
  /**
   * The pending files of the compared document, each with its revision when it
   * was compared: what Publish and Discard send back. Empty against `origin`.
   */
  revisions: Record<string, string | null>;
}

/**
 * Whether a file of `owner` can be part of the document that `target` compares.
 * An ID change can take its collection's order file along (`detectRenames`).
 */
export function ownedByTarget(owner: ChangeOwner, target: CompareTarget): boolean {
  if (target.kind === "entry") {
    if (owner.kind === "order") return target.from !== undefined && owner.collection === target.collection;
    return owner.kind === "entry" && owner.collection === target.collection && (owner.id === target.id || owner.id === target.from);
  }
  if (target.kind === "singleton") return owner.kind === "singleton" && owner.name === target.name;
  return owner.kind === "order" && owner.collection === target.collection;
}

export function describeProblems(problems: StagingProblem[]): string {
  const names = problems.map((problem) => problem.label);
  const listed = names.slice(0, 3).join(", ") + (names.length > 3 ? ", …" : "");
  return `The pending changes cannot be published until they are valid: ${listed}.`;
}

/** Field issues with the file path folded in, for the flat API envelope. */
export function flattenProblems(problems: StagingProblem[]): FieldIssue[] {
  return problems.flatMap((problem) =>
    problem.issues.map((issue) => ({
      path: issue.path ? `${problem.path}: ${issue.path}` : problem.path,
      message: issue.message,
    })),
  );
}
