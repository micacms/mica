/** Blocks: the builder, and the checks of a block's name and of its card in the editor (docs/adr/0049-blocks.md). */

import { isLocalizedObject, withoutLocales } from "./locale.js";
import type { AnyField, Block, BlockIcon, BlockOptions, BlocksField, FieldKind, FieldMap, RichTextField } from "./types.js";

/** A named set of fields, defined one time in `blocks` of `defineSite`. See `object` for why `fields` is omitted from the left side. */
export function block<O extends BlockOptions>(options: O): Omit<Block, "fields"> & O {
  return { type: "block", name: "", ...options } as Omit<Block, "fields"> & O;
}

/** Whether a field permits blocks: a `blocks()` field, or rich text with the option `blocks`. */
const permitsBlocks = (field: AnyField): field is BlocksField | RichTextField => field.kind === "blocks" || (field.kind === "richText" && field.blocks !== undefined);

/** A copy of `fields` with `change` applied to each field that permits blocks, also in an object. */
function mapBlocksFields(fields: FieldMap, change: (field: BlocksField | RichTextField) => AnyField): FieldMap {
  return Object.fromEntries(
    Object.entries(fields).map(([key, field]): [string, AnyField] => {
      if (permitsBlocks(field)) return [key, change(field)];
      return [key, field.kind === "object" ? { ...field, fields: mapBlocksFields(field.fields, change) } : field];
    }),
  );
}

/**
 * Puts the permitted blocks into each field that names them, so that a function that has only the fields knows the
 * fields of each item. A name that is not a block of the site has no definition: `checkFields` refuses it.
 */
export const withDefinitions = (fields: FieldMap, blocks: Record<string, Block>): FieldMap =>
  mapBlocksFields(fields, (field) => ({
    ...field,
    definitions: Object.fromEntries(
      (Array.isArray(field.blocks) ? field.blocks : []).filter((name) => Object.hasOwn(blocks, name)).map((name) => {
        const block = blocks[name]!;
        return [name, field.kind === "richText" ? { ...block, fields: withoutLocales(block.fields) } : block];
      }),
    ),
  }));

/** The reverse, for the manifest: it has each block one time. */
export const withoutDefinitions = (fields: FieldMap): FieldMap => mapBlocksFields(fields, ({ definitions: _, ...field }) => field);

/** The names of the blocks that `fields` can hold. */
export function usedBlocks(fields: FieldMap): string[] {
  return Object.values(fields).flatMap((field) => (permitsBlocks(field) ? field.blocks! : field.kind === "object" ? usedBlocks(field.fields) : []));
}

/** Why a block cannot be in rich text, as the end of a sentence; null when it can. */
export function textBlockProblem({ fields }: Block): string | null {
  // Markdoc reads the start of such a name as a value: `nullable="x"` is null, then `able="x"`.
  const name = Object.keys(fields).find((key) => /^(?:true|false|null)/.test(key));
  if (name) return `has a field with the name "${name}". In a Markdoc tag, a name cannot start with "true", "false" or "null"`;
  if (Object.values(fields).filter((field) => field.kind === "richText").length > 1) return "has two rich-text fields. One can be between the tags of a block";
  const nested = (map: FieldMap): boolean =>
    Object.values(map).some((field) => (field.kind === "object" || field.kind === "repeater") && (Object.values(field.fields).some((one) => one.kind === "richText") || nested(field.fields)));
  return nested(fields) ? "has rich text in an object or in a repeater" : null;
}

/** The tags that Markdoc has itself: in rich text, a block is a tag with the block's name. */
export const MARKDOC_TAGS: readonly string[] = ["else", "if", "partial", "slot", "table"];

// A record, so that the compiler finds a name that is missing here.
const ICONS: Record<BlockIcon, true> = {
  audio: true,
  button: true,
  calendar: true,
  chart: true,
  code: true,
  columns: true,
  file: true,
  form: true,
  gallery: true,
  image: true,
  info: true,
  link: true,
  list: true,
  map: true,
  people: true,
  person: true,
  question: true,
  quote: true,
  star: true,
  table: true,
  text: true,
  video: true,
};

/** Every icon name, in alphabetical order. */
export const BLOCK_ICONS = Object.keys(ICONS) as BlockIcon[];

/** The kinds whose value a card can show as one line of text. */
const LINE_KINDS: readonly FieldKind[] = ["text", "textarea", "number", "date", "email", "url", "id", "select", "relation", "tags"];

export interface CardProblem {
  option: "icon" | "titleField" | "summaryFields" | "thumbnailField";
  /** Only for one item of `summaryFields`: the item. The other items are not affected. */
  item?: unknown;
  /** The end of a sentence that starts with the block. */
  problem: string;
}

/**
 * What is wrong with the block's card. No stored value depends on the card: `defineSite` refuses such an option, and a
 * reader of a manifest leaves it out. The values can be of any type, because a manifest is untrusted input.
 */
export function cardProblems(def: BlockOptions): CardProblem[] {
  const found: CardProblem[] = [];
  const field = (key: unknown): AnyField | undefined => (typeof key === "string" && Object.hasOwn(def.fields, key) ? storedField(def.fields[key]!) : undefined);
  const lineProblem = (option: CardProblem["option"], key: unknown): string | null => {
    const kind = field(key)?.kind;
    if (kind === undefined) return `has the ${option} ${JSON.stringify(key)}, which is not one of its fields`;
    if (!LINE_KINDS.includes(kind)) return `has the ${option} ${JSON.stringify(key)}, which a card cannot show as text. Use a field of the kind ${LINE_KINDS.join(", ")}`;
    return null;
  };

  if (def.icon !== undefined && !BLOCK_ICONS.includes(def.icon)) {
    found.push({ option: "icon", problem: `has the unknown icon ${JSON.stringify(def.icon)}. Use one of: ${BLOCK_ICONS.join(", ")}` });
  }
  const title = def.titleField === undefined ? null : lineProblem("titleField", def.titleField);
  if (title) found.push({ option: "titleField", problem: title });
  if (def.summaryFields !== undefined) {
    if (!Array.isArray(def.summaryFields)) found.push({ option: "summaryFields", problem: "has `summaryFields` that are not a list of field keys" });
    else {
      for (const item of def.summaryFields as unknown[]) {
        const problem = lineProblem("summaryFields", item);
        if (problem) found.push({ option: "summaryFields", item, problem });
      }
    }
  }
  if (def.thumbnailField !== undefined) {
    const media = field(def.thumbnailField);
    if (media?.kind !== "media" || !acceptsImages(media.accept)) {
      found.push({ option: "thumbnailField", problem: `has the thumbnailField ${JSON.stringify(def.thumbnailField)}, which is not a media field that accepts images` });
    }
  }
  return found;
}

/** Not `acceptedFileTypes`: it needs a valid `accept`, and `checkFields` refuses one that is not. */
function acceptsImages(accept: unknown): boolean {
  return accept === undefined || accept === "any" || accept === "image" || (Array.isArray(accept) && accept.includes("image"));
}

/** The field that holds a value: for a localized field, the field of its first locale. */
function storedField(field: AnyField): AnyField | undefined {
  return field.kind === "object" && isLocalizedObject(field) ? Object.values(field.fields)[0] : field;
}
