/** The texts of a document that a person wrote as prose: what a check of the language reads. */

import { isLocalizedObject } from "./locale.js";
import { markdocProse } from "./rich-text.js";
import { readTextBlocks, withoutTextBlocks } from "./text-blocks.js";
import type { FieldMap, PluginText } from "./types.js";
import { walkFields } from "./walk.js";

/** Every `text`, `textarea` and `richText` value that is not empty, nested fields and blocks in rich text included. A hidden field is left out with all that is in it: an editor cannot change it. */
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
    const locale = localized.has(at.slice(0, -1).join(".")) ? { locale: String(at.at(-1)) } : {};
    if (field.kind !== "richText") {
      texts.push({ path, text: value, ...locale });
      return;
    }
    const { blocks } = readTextBlocks(field, value);
    const text = markdocProse(withoutTextBlocks(value, blocks));
    if (text.trim() !== "" || blocks.length === 0) texts.push({ path, text, ...locale });
    for (const [index, block] of blocks.entries()) {
      for (const one of documentTexts(block.fields, block.values)) texts.push({ ...one, path: `${path}.${index}.${one.path}`, ...locale });
    }
  });
  return texts;
}
