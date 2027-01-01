/** Formatted text, with the images and the blocks in it. */
import { BLOCK_KEY, defaultValues, type FieldMap, isMediaPath, isRecord, type RichTextField, validateFields } from "@micacms/core/internal";

import { inLanguage, t } from "@/lib/language";
// The Mica editor's own reader and writer, so that both write the same file for the same text.
import { type ProseMirrorNode, readMarkdoc, TEXT_BLOCK, toMarkdoc } from "@/lib/markdoc";

import { find, set } from "./changes";
import { drafts, openDraft, rowOf } from "./form";
import { titlesFor } from "./lists";
import type { Data } from "./site";

/** The document of a formatted text; `locked` says what the text has that a document cannot hold. */
export function richText(number: number, id: string) {
  const { field, holder, key } = find(drafts.get(number)!, id);
  const { unsupported, doc } = readMarkdoc(holder[key] as string | null, field as RichTextField);
  const blocks = Object.entries((field as RichTextField).definitions ?? {}).map(([value, block]) => ({ value, label: block.label }));
  return { doc, locked: unsupported, blocks };
}

/** The Markdoc of a document, without a change to the draft: to check that Swift can give a text back as it was. */
export const markdoc = (number: number, id: string, doc: ProseMirrorNode) => toMarkdoc(doc, find(drafts.get(number)!, id).field as RichTextField);

export const setRichText = (number: number, id: string, doc: ProseMirrorNode) => set(number, id, markdoc(number, id, doc));

/** An image has the form of a media field, so that it has the same photos, library and description. */
const imageFields = (path: string): FieldMap => path && !isMediaPath(path)
  // The app cannot replace an image of another website, but its description can change.
  ? { alt: { kind: "text", label: t("What the image shows"), required: true } }
  : ({ image: { kind: "media", label: t("Image"), accept: "image", alt: "required", required: true } });
/** The description as the text keeps it: one line, without the square brackets that would end it. */
const oneLine = (text: unknown) => String(text ?? "").replace(/\s+/g, " ").trim().replaceAll("[", "(").replaceAll("]", ")");
/** Markdown keeps a space or a letter outside ASCII percent-encoded. The converter encodes the path again. */
function pathOf(src: unknown): string {
  try {
    const path = decodeURI(String(src ?? ""));
    if (isMediaPath(path)) return path;
  } catch { /* Not encoded. */ }
  return String(src ?? "");
}
const blockOf = (number: number, id: string, name: unknown) => {
  const { definitions } = find(drafts.get(number)!, id).field as RichTextField;
  const block = definitions?.[String(name)];
  if (!block) throw new Error(`The text does not permit the block "${String(name)}".`);
  return { block, definitions: definitions! };
};

export const newBlock = (number: number, id: string, name: string) => ({ type: TEXT_BLOCK, attrs: { name, values: defaultValues(blockOf(number, id, name).block.fields), source: null } });

/** What the text shows for an image or a block, with the first problem that Publish would refuse. */
export function card(number: number, id: string, { type, attrs = {} }: ProseMirrorNode) {
  if (type === "image") return { title: String(attrs["alt"] ?? ""), summary: "", thumbnail: pathOf(attrs["src"]) };
  const { block, definitions } = blockOf(number, id, attrs["name"]);
  const result = validateFields<Data>(block.fields, attrs["values"] as Data, { enforceRequired: true });
  const row = { ...(attrs["values"] as Data), [BLOCK_KEY]: attrs["name"] };
  const { title, summary, thumbnail } = rowOf({ kind: "blocks", blocks: Object.keys(definitions), definitions }, row, 0, "", drafts.get(number)!.titles, [], true);
  return { title, summary, thumbnail, issue: result.ok ? undefined : inLanguage(result.issues[0]!.message) };
}

/** Opens an image or a block of a text as a document of its own. `piece` then gives its node after each change. */
export async function editPiece(number: number, id: string, node: ProseMirrorNode) {
  const { name, id: entry } = drafts.get(number)!;
  const { type, attrs = {} } = node;
  const isImage = type === "image";
  const path = pathOf(attrs["src"]);
  const fields = isImage ? imageFields(path) : blockOf(number, id, attrs["name"]).block.fields;
  const data: Data = isImage && "alt" in fields ? { alt: attrs["alt"] ?? "" } : isImage ? { image: path ? { path, alt: attrs["alt"] || null } : null } : (attrs["values"] as Data);
  const title = isImage ? t("Image") : blockOf(number, id, attrs["name"]).block.label;
  const opened = openDraft({ name, id: entry, fields, data, titles: await titlesFor(fields), issues: [], followsTitle: false, piece: { node, title } });
  if (!isImage || path) piece(opened);
  return opened;
}

/** The node of an open image or block; null for an image without a file or a description. */
export function piece(number: number): ProseMirrorNode | null {
  const draft = drafts.get(number)!, { fields, data } = draft, { node } = draft.piece!;
  const isImage = node.type === "image";
  const result = validateFields<Data>(fields, data, { enforceRequired: isImage });
  draft.issues = result.ok ? [] : result.issues;
  // The tag is written again.
  if (!isImage) return { ...node, attrs: { ...node.attrs, values: data, source: null } };
  const image = isRecord(data["image"]) ? data["image"] : { path: node.attrs?.["src"], alt: data["alt"] };
  const alt = oneLine(image["alt"]);
  // The app does not show the title of an image. It belongs to the image, so another one starts without it.
  const title = pathOf(node.attrs?.["src"]) === pathOf(image["path"]) && node.attrs?.["title"] ? { title: node.attrs["title"] } : {};
  return result.ok && alt ? { type: "image", attrs: { src: image["path"], alt, ...title } } : null;
}
