/**
 * Folders of the media library. `MEDIA_FOLDER` is where an upload from a form goes: the folder of its entry or
 * settings page, such as `media/projects/haus-a`, when the library has a folder for the collection. Not provided
 * outside a form.
 *
 * The Media view names a folder without `media/`: `projects/haus-a`, and "" for the top of the library.
 */

import type { ComputedRef, InjectionKey } from "vue";

import { toId } from "@micacms/core/internal";

import { byName } from "@/lib/language";

export const MEDIA_FOLDER: InjectionKey<ComputedRef<string>> = Symbol("media folder");

/** The folder of a file in the words of the library: `projects/haus-a`, or nothing for a file at its top. */
export const folderLabel = (path: string): string => path.split("/").slice(2, -1).join("/");

/** Whether the file is in `folder` itself: `/media/projects/haus-a/front.jpg` in `media/projects/haus-a`. */
export const isInFolder = (path: string, folder: string): boolean => path.slice(1, path.lastIndexOf("/")) === folder;

/** The path of a file `name` in a folder of the library. */
export const pathIn = (folder: string, name: string): string => ["/media", folder, name].filter(Boolean).join("/");

/** Whether the file is in the folder or in one below it. Every file is below the top. */
export const isBelow = (path: string, folder: string): boolean => folder === "" || path.startsWith(`/media/${folder}/`);

/** The name that an editor typed for a file, without the extension that the file keeps: "Salon.jpg" is `Salon` for a `.jpeg`. */
export function withoutExtension(typed: string, extension: string): string {
  const same = /^\.jpe?g$/i.test(extension) ? [".jpg", ".jpeg"] : [extension.toLowerCase()];
  const found = same.find((end) => end && typed.toLowerCase().endsWith(end));
  return found ? typed.slice(0, -found.length) : typed;
}

/** The folders directly in `folder`, with the number of files in and below each. */
export function foldersIn(paths: readonly string[], folder: string): Array<{ folder: string; name: string; count: number }> {
  const depth = folder === "" ? 0 : folder.split("/").length;
  const counts = new Map<string, number>();
  for (const path of paths) {
    const parts = folderLabel(path).split("/");
    if (!isBelow(path, folder) || !parts[depth]) continue;
    const child = parts.slice(0, depth + 1).join("/");
    counts.set(child, (counts.get(child) ?? 0) + 1);
  }
  return [...counts].map(([child, count]) => ({ folder: child, name: child.split("/").at(-1)!, count })).sort((a, b) => byName(a.name, b.name));
}

/** Every folder that has a file in it or below it, sorted. */
export function allFolders(paths: readonly string[]): string[] {
  const found = new Set<string>();
  for (const path of paths) {
    const parts = folderLabel(path).split("/").filter(Boolean);
    parts.forEach((_, index) => found.add(parts.slice(0, index + 1).join("/")));
  }
  return [...found].sort(byName);
}

/**
 * A folder that an editor typed: "Städte / Port of Hamburg" is `staedte/port-of-hamburg`. A name that is there keeps its
 * form. Null for a part without a letter or a digit.
 */
export function toFolder(typed: string, existing: readonly string[]): string | null {
  const parts = typed.split("/").map((part) => part.trim());
  while (parts[0] === "") parts.shift();
  while (parts.at(-1) === "") parts.pop();
  let folder = "";
  for (const part of parts) {
    const at = (name: string) => (folder ? `${folder}/${name}` : name);
    const there = existing.find((other) => other.toLowerCase() === at(part).toLowerCase());
    const name = there ?? (toId(part) ? at(toId(part)) : null);
    if (name === null) return null;
    folder = name;
  }
  return folder;
}
