/**
 * Turns a raw before/after pair into rows an editor reads.
 *
 * The server's comparison is two documents of field data, and the core finds
 * the values that changed. Here each value is written the way its field type
 * would show it — never as JSON with quotes.
 */

import { canonicalJson, compareDocuments, isRecord, singleValue, type AnyField, type BlocksField, type FieldMap, type NameOfRow } from "@micacms/core/internal";

import { blockCard, blockLabel } from "@/lib/blocks";
import { t } from "@/lib/language";
import { placeOf } from "@/lib/location";

/** One changed value, named and rendered for both sides. */
export interface CompareRow {
  /** Unique among the rows — the dotted path of the leaf. */
  path: string;
  /** Breadcrumb of labels, e.g. `["Opening hours", "2", "Day"]`. */
  label: string[];
  /** The field's kind, as a rendering hint (`richText` wants more room). */
  kind: string;
  /** Display strings; null on the side where the document does not exist. */
  before: string | null;
  after: string | null;
}

/**
 * The changed fields between two documents, in model order.
 *
 * A side that is null means the document itself is absent there (a creation
 * or a deletion); every present value on the other side becomes a row, so the
 * comparison doubles as a summary of the new or removed document.
 */
export function compareRows(
  fields: FieldMap,
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): CompareRow[] {
  return compareDocuments(fields, before, after, rowName).map(({ kind, path, label, field, ...change }) => {
    const words = (value: unknown): string => {
      if (kind === "value") return displayValue(field, value);
      if (kind === "item") return canonicalJson(value);
      const items = Array.isArray(value) ? (value as unknown[]) : [];
      return items.map((item, index) => `${index + 1}. ${blockCaption(field as BlocksField, item)}`).join("\n") || t("Empty");
    };
    return {
      path,
      label: kind === "order" ? [...label, t("Order")] : label,
      kind: field.kind,
      before: before === null ? null : words(change.before),
      after: after === null ? null : words(change.after),
    };
  });
}

/** A block by its caption, a row by its summary field where one is set, else by its number. */
const rowName: NameOfRow = (field, row, index) => {
  if (field.kind === "blocks") return blockCaption(field, row);
  const value = field.itemLabel ? singleValue(field.fields[field.itemLabel], row[field.itemLabel]) : undefined;
  return typeof value === "string" && value !== "" ? value : `${index + 1}`;
};

/** "Quote: They told us…": two blocks of the same kind need more than its name. */
function blockCaption(field: BlocksField, item: unknown): string {
  const label = blockLabel(field, item);
  const { title } = blockCard(field, isRecord(item) ? item : {});
  return title === label ? label : `${label}: ${title}`;
}

/**
 * A field value as the editor would say it — `displayValue` never shows JSON.
 * Null on both ends of a row is prevented by the change filter, so "Empty"
 * only ever appears opposite a real value.
 */
export function displayValue(field: AnyField, value: unknown): string {
  if (value === null || value === undefined || value === "") return t("Empty");

  if (field.kind === "boolean") return value === true ? t("Yes") : t("No");

  if (field.kind === "select") {
    const values = Array.isArray(value) ? value : [value];
    return values
      .map((entry) => field.options.find((option) => option.value === entry)?.label ?? String(entry))
      .join(", ");
  }

  if (field.kind === "media") {
    const values = Array.isArray(value) ? value : [value];
    if (values.length === 0) return t("Empty");
    return values
      .map((entry) => {
        // A media value is `{ path, alt }`, or `{ provider, id, … }` for a file at a provider.
        const { path, alt, id } = isRecord(entry) ? entry : {};
        const name = typeof path === "string" ? (path.split("/").at(-1) ?? path) : String(id ?? "");
        return typeof alt === "string" && alt ? `${name} ("${alt}")` : name;
      })
      .join(", ");
  }

  if (field.kind === "location") {
    const place = placeOf(value);
    if (place) return `${place.latitude.toFixed(5)}, ${place.longitude.toFixed(5)}`;
  }

  if (Array.isArray(value)) return value.length === 0 ? t("Empty") : value.map(String).join(", ");
  if (typeof value === "object") return canonicalJson(value);

  return String(value);
}
