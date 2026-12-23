/** The names of blocks, as the editor shows them. */

import { BLOCK_KEY, type BlocksField } from "@micacms/core/internal";

/** The label of an item's block; the stored name when the field does not permit the block. */
export function blockLabel(field: BlocksField, item: Record<string, unknown>): string {
  const name = String(item[BLOCK_KEY] ?? "");
  return field.definitions?.[name]?.label ?? (name || "Unknown block");
}
