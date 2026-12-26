/**
 * Turns a raw before/after pair into rows an editor reads.
 *
 * The server's comparison is two documents of field data; everything friendly
 * about it happens here, where the model is at hand: fields get their labels,
 * nesting becomes a breadcrumb, unchanged values disappear, and each value is
 * written the way its field type would show it — never as JSON with quotes.
 */

import { BLOCK_KEY, ROW_KEY, rowFields, singleValue, type AnyField, type BlocksField, type FieldMap } from "@micacms/core/internal";

import { humanise } from "@/composables/useField";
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
  return walk(fields, before, after, [], []);
}

function walk(
  fields: FieldMap,
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
  path: string[],
  label: string[],
): CompareRow[] {
  const rows: CompareRow[] = [];

  for (const [name, field] of Object.entries(fields)) {
    if (field.hidden) continue;

    const a = before === null ? undefined : before[name];
    const b = after === null ? undefined : after[name];
    const at = [...path, name];
    const named = [...label, field.label ?? humanise(name)];

    // Null means "this side's document does not exist" all the way down. A
    // *value* that is merely missing inside an existing document becomes an
    // empty record instead, so its leaves read as Empty rather than vanish.
    if (field.kind === "object") {
      rows.push(
        ...walk(
          field.fields,
          before === null ? null : (asRecord(a) ?? {}),
          after === null ? null : (asRecord(b) ?? {}),
          at,
          named,
        ),
      );
      continue;
    }

    if (field.kind === "repeater") {
      rows.push(
        ...repeaterRows(field.fields, field.itemLabel, asList(a), asList(b), at, named, {
          before: before !== null,
          after: after !== null,
        }),
      );
      continue;
    }

    if (field.kind === "blocks") {
      rows.push(...blockRows(field, asList(a), asList(b), at, named, { before: before !== null, after: after !== null }));
      continue;
    }

    if (canonical(a) === canonical(b)) continue;

    rows.push({
      path: at.join("."),
      label: named,
      kind: field.kind,
      before: before === null ? null : displayValue(field, a),
      after: after === null ? null : displayValue(field, b),
    });
  }

  return rows;
}

/**
 * Repeater items compared by position. Position is what the editor sees and
 * what the file stores; chasing moved items across indexes would guess.
 */
function repeaterRows(
  fields: FieldMap,
  itemLabel: string | undefined,
  before: Array<Record<string, unknown>> | null,
  after: Array<Record<string, unknown>> | null,
  path: string[],
  label: string[],
  present: { before: boolean; after: boolean },
): CompareRow[] {
  const rows: CompareRow[] = [];
  const count = Math.max(before?.length ?? 0, after?.length ?? 0);

  for (let index = 0; index < count; index++) {
    const a = before?.[index] ?? (present.before ? {} : null);
    const b = after?.[index] ?? (present.after ? {} : null);

    // Name the item by its summary field where one is set, else its number.
    const caption = (item: Record<string, unknown> | null) => {
      const value = itemLabel ? singleValue(fields[itemLabel], item?.[itemLabel]) : undefined;
      return typeof value === "string" && value !== "" ? value : `${index + 1}`;
    };

    rows.push(...walk(fields, a, b, [...path, String(index)], [...label, caption(b ?? a)]));
  }

  return rows;
}

/**
 * Blocks compared by their key and their name: a moved block is the same block, and another block with the key of an
 * old one is not. The list itself is a row when a block is added, removed or moved: the blocks in their order.
 */
function blockRows(
  field: BlocksField,
  before: unknown[] | null,
  after: unknown[] | null,
  path: string[],
  label: string[],
  present: { before: boolean; after: boolean },
): CompareRow[] {
  const olds = blocksById(before, after);
  const news = blocksById(after, before);
  const names = (items: Map<string, unknown>) => [...items.values()].map((item, index) => `${index + 1}. ${blockCaption(field, item)}`).join("\n") || t("Empty");
  const rows: CompareRow[] = [];
  if ([...olds.keys()].join("\n") !== [...news.keys()].join("\n")) {
    const moved = olds.size === news.size && [...olds.keys()].every((id) => news.has(id));
    rows.push({ path: path.join("."), label: moved ? [...label, t("Order")] : label, kind: field.kind, before: present.before ? names(olds) : null, after: present.after ? names(news) : null });
  }

  for (const id of new Set([...news.keys(), ...olds.keys()])) {
    const a = olds.get(id);
    const b = news.get(id);
    const at = [...path, id];
    const named = [...label, blockCaption(field, b ?? a)];
    const fields = rowFields(field, b ?? a);
    if (fields) {
      rows.push(...walk(fields, asRecord(a) ?? (present.before ? {} : null), asRecord(b) ?? (present.after ? {} : null), at, named));
    } else if (a !== undefined && b !== undefined && canonical(a) !== canonical(b)) {
      // The model does not have the fields of this block, so there is no label for each value.
      rows.push({ path: at.join("."), label: named, kind: field.kind, before: canonical(a), after: canonical(b) });
    }
  }

  return rows;
}

/** "Quote: They told us…": two blocks of the same kind need more than its name. */
function blockCaption(field: BlocksField, item: unknown): string {
  const label = blockLabel(field, item);
  const { title } = blockCard(field, asRecord(item) ?? {});
  return title === label ? label : `${label}: ${title}`;
}

/**
 * The items by an ID that a move does not change: the key and the block. An item without a key
 * has the key of the same block at its place in the other list, because the first save gives the keys. Else, or with the
 * key of another item, it has its place.
 */
function blocksById(items: unknown[] | null, others: unknown[] | null): Map<string, unknown> {
  const result = new Map<string, unknown>();
  for (const [index, item] of (items ?? []).entries()) {
    const { [ROW_KEY]: own, [BLOCK_KEY]: name } = asRecord(item) ?? {};
    const other = asRecord(others?.[index]);
    const key = own ?? (other?.[BLOCK_KEY] === name ? other?.[ROW_KEY] : undefined);
    const id = `${String(key)} ${String(name)}`;
    result.set(typeof key === "string" && !result.has(id) ? id : `${index} ${String(name)}`, item);
  }
  return result;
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
        const { path, alt, id } = asRecord(entry) ?? {};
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
  if (typeof value === "object") return canonical(value);

  return String(value);
}

/* ------------------------------------------------------------------ */

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asList(value: unknown): Array<Record<string, unknown>> | null {
  return Array.isArray(value) ? (value as Array<Record<string, unknown>>) : null;
}

/** Canonical JSON — keys sorted, so a rebuilt object compares equal. */
function canonical(value: unknown): string {
  return JSON.stringify(value ?? null, (_key, entry: unknown) => {
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) return entry;
    const record = entry as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) sorted[key] = record[key];
    return sorted;
  });
}
