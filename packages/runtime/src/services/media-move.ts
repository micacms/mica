/**
 * A move of media files: the files, and the paths in all documents that use them, in one write. It is a pending
 * change like any other.
 */

import { isMediaPath } from "@micacms/core/internal";

import type { RuntimeContext } from "../context.js";
import { ApiError, badRequest } from "../lib/errors.js";
import { ConflictError } from "../workspace/files.js";
import type { ApplyMedia } from "./media.js";

/** Writes changes of the library, with the new paths in the documents. */
export const applyMedia = (ctx: RuntimeContext, done?: (documents: number) => void): ApplyMedia => async (changes, moves) => {
  if (moves.size === 0) return ctx.site.contentRepository.apply({ changes });
  const relinks = await ctx.services.content.relinkMedia(moves);
  // The documents before the deletes: the changes are in the order that a reader of the files can see.
  const deletes = changes.filter((change) => change.type === "delete");
  const others = changes.filter((change) => change.type !== "delete");
  try {
    await ctx.site.contentRepository.apply({ changes: [...others, ...relinks.changes, ...deletes], expect: relinks.expect });
  } catch (error) {
    if (error instanceof ConflictError) throw new ApiError("conflict", "An entry or page that uses this file changed at the same time. Try again.");
    throw error;
  }
  done?.(relinks.documents);
};

/** Moves or renames files. `moves` has the old and the wanted path of each, as a media field holds them. */
export async function moveMedia(
  ctx: RuntimeContext,
  moves: ReadonlyArray<{ from: string; to: string }>,
): Promise<{ moved: Array<{ from: string; to: string }>; documents: number }> {
  for (const path of moves.flatMap(({ from, to }) => [from, to])) {
    if (!isMediaPath(path)) throw badRequest(`"${path}" is not a path in the media library.`);
  }
  let documents = 0;
  const moved = await ctx.services.media.move(moves, applyMedia(ctx, (count) => (documents = count)));
  return { moved: [...moved].map(([from, to]) => ({ from, to })), documents };
}
