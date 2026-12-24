/**
 * A delete of media files: a pending change like any other, refused while
 * something uses one of the files.
 */

import { contentPath, isMediaPath } from "@micacms/core/internal";

import type { RuntimeContext } from "../context.js";
import { ApiError, badRequest, notFound } from "../lib/errors.js";
import type { Referrer } from "./links.js";

/** Deletes the files at `paths`, each as a media field holds it, or none of them. */
export async function deleteMedia(ctx: RuntimeContext, paths: string[]): Promise<void> {
  for (const path of paths) {
    if (!isMediaPath(path)) throw badRequest(`"${path}" is not a media file.`);
  }
  // A field that this build does not know can use the file.
  const [readOnly] = ctx.site.readOnly.values();
  if (readOnly) throw new ApiError("conflict", `Mica cannot tell whether these files are used. ${readOnly}`);
  for (const path of paths) {
    if ((await ctx.services.media.read(path)) === null) throw notFound(`There is no file "${path}".`);
  }

  const { uses, unreadable } = await ctx.services.content.mediaUses(paths);
  if (unreadable.length > 0) {
    throw new ApiError("conflict", `Mica cannot read ${unreadable.join(", ")}, so it cannot tell whether these files are used.`);
  }
  const used = paths.filter((path) => (uses[path] ?? []).length > 0);
  if (used.length > 0) throw new ApiError("conflict", used.map((path) => describeUses(path, uses[path]!)).join(" "));

  await ctx.site.contentRepository.apply({ changes: paths.map((path) => ({ type: "delete" as const, path: contentPath(path) })) });
}

function describeUses(path: string, referrers: Referrer[]): string {
  const names = referrers.map((item) => item.title);
  const listed = names.slice(0, 3).join(", ") + (names.length > 3 ? ` and ${names.length - 3} more` : "");
  return `"${path.split("/").at(-1)}" is still used by ${listed}. Remove it there first.`;
}
