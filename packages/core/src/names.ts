/** The names that Mica gives to new entries and files. */

import { resolveIdField, resolveTitleField } from "./define.js";
import { singleValue } from "./locale.js";
import { toId } from "./to-id.js";
import type { Collection } from "./types.js";

/** The ID that an entry asks for: the value of its ID field, else its title as an ID. Empty without both. */
export function wantedId(def: Collection, data: Record<string, unknown>): string {
  const own = data[resolveIdField(def)!];
  if (typeof own === "string" && own.trim()) return own.trim();
  // Not `entryTitle`, whose "Untitled" would give every entry without a title the same ID.
  const titleKey = resolveTitleField(def);
  const title = titleKey ? singleValue(def.fields[titleKey], data[titleKey]) : undefined;
  return typeof title === "string" ? toId(title.trim()) : "";
}

/** The name of an upload without its extension: safe as a path segment and as part of a URL. */
export function uploadName(fileName: string): string {
  return toId(fileName.replace(/\.[^.]*$/, "")).slice(0, 80) || "upload";
}

/** The first name that is free: `nameWith("")`, then `nameWith("-2")`, `nameWith("-3")` and so on. */
export async function firstFree(nameWith: (suffix: string) => string, isTaken: (name: string) => boolean | Promise<boolean>): Promise<string> {
  for (let count = 1; ; count++) {
    const name = nameWith(count === 1 ? "" : `-${count}`);
    if (!(await isTaken(name))) return name;
  }
}
