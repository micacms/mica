/**
 * An upload, the same for every interface that offers it: the editor and an agent.
 */

import path from "node:path";

import { isMediaPath, mediaFileTypeOf, type MediaAccept } from "@micacms/core/internal";

import type { RuntimeContext } from "../context.js";
import { badRequest, notFound } from "../lib/errors.js";
import { applyMedia } from "./media-move.js";
import type { UploadedFile } from "./media.js";

export interface UploadInput {
  body: ReadableStream<Uint8Array>;
  /** The file's own name, for the new name. */
  name: string;
  /** The announced size, to refuse a large file before it arrives. */
  size?: number;
  /** The folder in the media library that somebody chose, such as `media/projects/haus-a`. Without one, Mica chooses. */
  folder?: string;
  /** The folder of the entry or settings page that the file is for: used when the library has folders for its kind. */
  ownFolder?: string;
  accept?: MediaAccept;
}

/** Writes one file into the media library, or gives the file that has the same bytes. */
export function storeUpload(ctx: RuntimeContext, input: UploadInput): Promise<UploadedFile> {
  return store(ctx, input);
}

/** Puts an upload of the same kind in the place of a file. What uses the file then shows the new one. */
export async function replaceMedia(ctx: RuntimeContext, file: string, input: Pick<UploadInput, "body" | "name" | "size">): Promise<UploadedFile> {
  const old = isMediaPath(file) ? await ctx.services.media.info(file) : null;
  if (!old) throw notFound(`There is no file "${file}".`);
  const type = mediaFileTypeOf(old.mimeType);
  if (!type) throw badRequest("Mica cannot replace a file of this type.");
  return store(ctx, { ...input, folder: path.posix.dirname(file).slice(1), accept: [type] }, file);
}

async function store(ctx: RuntimeContext, input: UploadInput, replaces?: string): Promise<UploadedFile> {
  const received = await ctx.services.media.receive(input);
  try {
    const file = await ctx.services.media.place(received, applyMedia(ctx), replaces);
    // The upload does not wait for the preview, and does not fail without it.
    void ctx.services.imagePreviews.add(file.path).catch(() => {});
    return file;
  } catch (error) {
    await ctx.services.media.discard(received.temporary);
    throw error;
  }
}
