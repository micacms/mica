/** The blocks in a rich text, as nodes at the top level of the editor's document (docs/adr/0053-blocks-in-rich-text.md). */

import type { Node as DocumentNode } from "@tiptap/pm/model";
import { NodeSelection, Selection, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import type { ComputedRef, InjectionKey, Ref } from "vue";

import type { FieldIssue, RichTextField } from "@micacms/core/internal";

import type { TitleOf } from "@/lib/blocks";
import { TEXT_BLOCK } from "@/lib/markdoc";

/** What a rich-text field gives to the cards of the blocks in its text. */
export interface TextBlocks {
  field: Readonly<Ref<RichTextField>>;
  path: Readonly<Ref<string>>;
  issues: Readonly<Ref<FieldIssue[]>>;
  locked: Readonly<Ref<boolean>>;
  /** The language of the text, for the values in its blocks. */
  lang: ComputedRef<string | undefined>;
  /** The document after each change: a card finds its place in it. Null before the first change. */
  document: Readonly<Ref<DocumentNode | null>>;
  titleOf: TitleOf;
}

export const TEXT_BLOCKS: InjectionKey<TextBlocks> = Symbol("text-blocks");

export interface TextBlockPlace {
  /** The number of the block in the document, with the paragraphs: the live preview uses it. */
  place: number;
  /** The number of the block among the blocks: the path of its values uses it, such as `body.0.name`. */
  index: number;
  first: boolean;
  /** Nothing comes after it, or only the empty paragraph that the editor keeps at the end. */
  last: boolean;
}

const isEmptyParagraph = (node: DocumentNode): boolean => node.type.name === "paragraph" && node.childCount === 0;

/** Where the block at `position` of the document is. */
export function textBlockPlace(doc: DocumentNode, position: number): TextBlockPlace {
  let [place, index] = [0, 0];
  doc.forEach((node, offset) => {
    if (offset >= position) return;
    place += 1;
    if (node.type.name === TEXT_BLOCK) index += 1;
  });
  const after = doc.childCount - place - 1;
  return { place, index, first: place === 0, last: after <= 0 || (after === 1 && isEmptyParagraph(doc.lastChild!)) };
}

/**
 * Puts a block after the paragraph, list or block with the cursor, or in the place of an empty paragraph. Gives the
 * change and the position of the block.
 */
export function insertTextBlock(state: EditorState, attributes: { name: string; values: Record<string, unknown> }): { transaction: Transaction; position: number } {
  const node = state.schema.nodes[TEXT_BLOCK]!.create(attributes);
  const { $from, to } = state.selection;
  // Between two blocks, or with a block selected.
  if ($from.depth === 0) return { transaction: state.tr.insert(to, node), position: to };
  const [before, after] = [$from.before(1), $from.after(1)];
  if (isEmptyParagraph($from.node(1))) return { transaction: state.tr.replaceWith(before, after, node), position: before };
  return { transaction: state.tr.insert(after, node), position: after };
}

/** Puts the cursor behind a new image that is selected: into the empty paragraph after it, or into a new one. */
export function cursorAfterImage(transaction: Transaction): boolean {
  const { selection, doc } = transaction;
  if (!(selection instanceof NodeSelection)) return true;
  const next = doc.resolve(selection.to).nodeAfter;
  if (!next || !isEmptyParagraph(next)) transaction.insert(selection.to, doc.type.schema.nodes["paragraph"]!.create());
  transaction.setSelection(TextSelection.create(transaction.doc, selection.to + 1)).scrollIntoView();
  return true;
}

/** Moves the block at `position` one step: its neighbour goes to the other side. */
export function moveTextBlock(state: EditorState, position: number, direction: -1 | 1): Transaction | null {
  const index = state.doc.resolve(position).index(0);
  const [node, neighbour] = [state.doc.maybeChild(index), state.doc.maybeChild(index + direction)];
  if (!node || !neighbour) return null;
  if (direction === 1) {
    const after = position + node.nodeSize;
    return state.tr.delete(after, after + neighbour.nodeSize).insert(position, neighbour);
  }
  const before = position - neighbour.nodeSize;
  return state.tr.delete(before, position).insert(before + node.nodeSize, neighbour);
}

/*
 * The node comes from the document, not from the props of its card: ProseMirror gives a wrong size for a Vue proxy of a
 * node. Plain steps: Tiptap's own commands can also change the list beside the block.
 */

/** Puts a copy of the block at `position` below it. */
export function copyTextBlock(state: EditorState, position: number): Transaction {
  const node = state.doc.nodeAt(position)!;
  return state.tr.insert(position + node.nodeSize, node);
}

/** Removes the block at `position`. The cursor goes into the text after it, not onto the next block. */
export function removeTextBlock(state: EditorState, position: number): Transaction {
  const transaction = state.tr.delete(position, position + state.doc.nodeAt(position)!.nodeSize);
  const place = transaction.doc.resolve(position);
  const cursor = Selection.findFrom(place, 1, true) ?? Selection.findFrom(place, -1, true);
  return cursor ? transaction.setSelection(cursor) : transaction;
}
