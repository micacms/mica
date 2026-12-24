/**
 * Where an upload from a form goes: the folder of its entry or settings page in
 * the media library, such as `media/projects/haus-a`. Not provided outside a
 * form: the server then takes the folder of this month.
 */

import type { ComputedRef, InjectionKey } from "vue";

export const MEDIA_FOLDER: InjectionKey<ComputedRef<string>> = Symbol("media folder");

/** The folder of a file in the words of the library: `projects/haus-a`, or nothing for a file at its top. */
export const folderLabel = (path: string): string => path.split("/").slice(2, -1).join("/");

/** Whether the file is in `folder` itself: `/media/projects/haus-a/front.jpg` in `media/projects/haus-a`. */
export const isInFolder = (path: string, folder: string): boolean => path.slice(1, path.lastIndexOf("/")) === folder;
