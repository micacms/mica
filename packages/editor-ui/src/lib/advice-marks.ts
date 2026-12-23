/** The underlines of advice in a rich text: decorations, so that they are never a part of the stored text. */

import type { Node as DocumentNode } from "@tiptap/pm/model";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import type { Advice } from "@/api";
import { adviceId, placesOf } from "@/lib/advice";

/** The words of the document, each at its ProseMirror position. Code is left out, as in the text that a plugin gets. */
export function wordsOf(doc: DocumentNode): string {
  let words = "";
  doc.descendants((node, position) => {
    if (!node.isText || node.marks.some((mark) => mark.type.spec.code)) return !node.type.spec.code;
    words = words.padEnd(position, "\n") + node.text;
    return false;
  });
  return words;
}

export function adviceDecorations(doc: DocumentNode, items: readonly Advice[]): DecorationSet {
  if (items.length === 0) return DecorationSet.empty;
  return DecorationSet.create(
    doc,
    placesOf(wordsOf(doc), items).map(({ item, start, end }) => Decoration.inline(start, end, { class: "advice-mark", "data-advice": adviceId(item) })),
  );
}
