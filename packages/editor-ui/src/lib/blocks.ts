/** Blocks as the editor shows them: their names, and what their cards say. */

import { BLOCK_KEY, isRecord, singleValue, type AnyField, type Block, type BlocksField } from "@micacms/core/internal";

import { previewValue } from "@/lib/format";
import { t } from "@/lib/language";

/** The part of a field that says which blocks it permits: a `blocks()` field, or a rich text. */
export type BlockDefinitions = Pick<BlocksField, "definitions">;

/** The definition of an item's block; undefined for a block that the field does not permit. */
export function blockOf(field: BlockDefinitions, item: unknown): Block | undefined {
  const name = isRecord(item) ? item[BLOCK_KEY] : undefined;
  return typeof name === "string" && Object.hasOwn(field.definitions ?? {}, name) ? field.definitions![name] : undefined;
}

/** The label of an item's block; the stored name when the field does not permit the block. */
export function blockLabel(field: BlockDefinitions, item: unknown): string {
  const name = isRecord(item) ? String(item[BLOCK_KEY] ?? "") : "";
  return blockOf(field, item)?.label ?? (name || t("Unknown block"));
}

/** The field that holds a value: for a localized field, the field of its first locale. */
const stored = (field: AnyField | undefined): AnyField | undefined =>
  field?.kind === "object" && field.localized ? Object.values(field.fields)[0] : field;

/** The title of an entry that a relation names; undefined when it is not known. */
export type TitleOf = (target: string, id: string) => string | undefined;

/** The collections and reference sets whose titles the cards of a field show. */
export function cardRelations(field: BlockDefinitions): string[] {
  const targets = Object.values(field.definitions ?? {}).flatMap((block) =>
    [block.titleField, ...(block.summaryFields ?? [])].flatMap((key) => {
      const shown = key ? stored(block.fields[key]) : undefined;
      return shown?.kind === "relation" ? [shown.collection] : [];
    }),
  );
  return [...new Set(targets)];
}

export interface BlockCard {
  /** The value of the title field, else the name of the block. */
  title: string;
  /** The name of the block when the title is a value, and the values of the summary fields. */
  summary: string;
  /** The path of the image, from the content root. */
  thumbnail: string | null;
}

/** What the card of an item says. */
export function blockCard(field: BlockDefinitions, item: Record<string, unknown>, titleOf: TitleOf = () => undefined): BlockCard {
  const label = blockLabel(field, item);
  const block = blockOf(field, item);
  if (!block) return { title: label, summary: "", thumbnail: null };

  const line = (key: string | undefined): string => {
    const shown = key ? block.fields[key] : undefined;
    if (!key || !shown) return "";
    const own = stored(shown);
    const text = (value: unknown) => previewValue(value, shown).replace(/^—$/, "").trim();
    if (own?.kind !== "relation") return text(item[key]);
    const value = singleValue(shown, item[key]);
    const ids = own.multiple && Array.isArray(value) ? (value as unknown[]) : [value];
    return ids.map((id) => (typeof id === "string" ? (titleOf(own.collection, id) ?? id) : "")).filter(Boolean).join(", ");
  };
  const title = line(block.titleField);
  const values = (block.summaryFields ?? []).map(line).filter(Boolean).join(", ");
  const image = block.thumbnailField ? item[block.thumbnailField] : undefined;
  return {
    title: title || label,
    summary: [title ? label : "", values].filter(Boolean).join(" · "),
    thumbnail: thumbnailPath(image),
  };
}

/** The first image of a media value, of a gallery, or of a localized field's first locale that has one. */
function thumbnailPath(value: unknown): string | null {
  if (Array.isArray(value)) return value.map(thumbnailPath).find((path) => path !== null) ?? null;
  if (!isRecord(value)) return null;
  // From the extension, as the media field does.
  if (typeof value["path"] === "string") return /\.(jpe?g|png|webp|avif|gif)$/i.test(value["path"]) ? value["path"] : null;
  if ("provider" in value) return null;
  return thumbnailPath(Object.values(value));
}
