/** The names of blocks, as the editor shows them. */

import { BLOCK_KEY, isRecord, type BlocksField } from "@micacms/core/internal";

/** The label of an item's block; the stored name when the field does not permit the block. */
export function blockLabel(field: BlocksField, item: unknown): string {
  const name = isRecord(item) ? String(item[BLOCK_KEY] ?? "") : "";
  return field.definitions?.[name]?.label ?? (name || "Unknown block");
}
