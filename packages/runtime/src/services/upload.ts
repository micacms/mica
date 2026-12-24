/**
 * An upload, the same for every interface that offers it: the editor and an agent.
 */

import type { MediaAccept } from "@micacms/core/internal";

import type { RuntimeContext } from "../context.js";
import type { UploadedFile } from "./media.js";

export interface UploadInput {
  body: ReadableStream<Uint8Array>;
  /** The file's own name, for the new name. */
  name: string;
  /** The announced size, to refuse a large file before it arrives. */
  size?: number;
  /** The folder in the media library, such as `media/projects/haus-a`. Without one, the folder of this month. */
  folder?: string;
  accept?: MediaAccept;
}

/** Writes one file into the media library, or gives the file that has the same bytes. */
export async function storeUpload(ctx: RuntimeContext, input: UploadInput): Promise<UploadedFile> {
  const received = await ctx.services.media.receive(input);
  try {
    return await ctx.services.media.place(received, (changes) => ctx.site.contentRepository.apply({ changes }));
  } catch (error) {
    await ctx.services.media.discard(received.temporary);
    throw error;
  }
}
