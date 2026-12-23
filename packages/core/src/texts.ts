/** The texts of a document that a person wrote as prose: what a check of the language reads. */

import { isLocalizedObject } from "./locale.js";
import { markdocProse } from "./rich-text.js";
import type { FieldMap, PluginText } from "./types.js";
import { walkFields } from "./walk.js";

/** Every `text`, `textarea` and `richText` value that is not empty, nested fields included. A hidden field is left out with all that is in it: an editor cannot change it. */
export function documentTexts(fields: FieldMap, data: Record<string, unknown>): PluginText[] {
  const texts: PluginText[] = [];
  const localized = new Set<string>();
  const hidden = new Set<string>();
  walkFields(fields, data, (field, value, at) => {
    const path = at.join(".");
    if (isLocalizedObject(field)) localized.add(path);
    if (field.hidden) hidden.add(path);
    if (at.some((_, index) => hidden.has(at.slice(0, index + 1).join(".")))) return;
    if (field.kind !== "text" && field.kind !== "textarea" && field.kind !== "richText") return;
    if (typeof value !== "string" || value.trim() === "") return;
    texts.push({
      path,
      text: field.kind === "richText" ? markdocProse(value) : value,
      ...(localized.has(at.slice(0, -1).join(".")) ? { locale: String(at.at(-1)) } : {}),
    });
  });
  return texts;
}
