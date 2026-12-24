/**
 * Summarises a content model.
 *
 * The admin already receives the whole model and could count fields itself, but
 * the interesting numbers are the recursive ones — objects and repeaters nest —
 * and the relation graph, which is only visible after walking every branch.
 * Doing it here keeps that walk in one place, next to the schema checks that
 * use the same shapes.
 *
 * Pure: it reads a `Site` and nothing else, so it is the same answer for the
 * same model whatever the state of the database.
 */

import {
  listedFields,
  resolveIdField,
  resolveTitleField,
  type AnyField,
  type FieldKind,
  type FieldMap,
  type Site,
} from "@micacms/core/internal";

interface KindUsage {
  kind: FieldKind;
  count: number;
}

interface RelationEdge {
  /** Collection or singleton the field is declared in. */
  from: string;
  fromType: "collection" | "singleton";
  /** Dotted path to the field, with `[]` marking a repeater. */
  path: string;
  /** Collection the relation points at. */
  to: string;
  multiple: boolean;
}

interface FieldCounts {
  /** Fields declared directly on the collection or singleton. */
  top: number;
  /** Every field, including those nested in objects and repeaters. */
  total: number;
  required: number;
}

export interface CollectionStats {
  name: string;
  label: string;
  fields: FieldCounts;
  titleField: string | null;
  idField: string | null;
  listed: number;
  sortable: boolean;
  /** Deepest level of nesting; 1 means no objects or repeaters. */
  depth: number;
}

interface SingletonStats {
  name: string;
  label: string;
  fields: FieldCounts;
  depth: number;
}

export interface SchemaStats {
  collections: CollectionStats[];
  singletons: SingletonStats[];
  totals: FieldCounts & { collections: number; singletons: number };
  /** Field kinds in use, most used first. */
  kinds: KindUsage[];
  relations: RelationEdge[];
}

/** The nested `fields` maps of a field, each with the path before its fields. */
function children(field: AnyField, path: string): Array<[string, FieldMap]> {
  if (field.kind === "object") return [[path, field.fields]];
  if (field.kind === "repeater") return [[`${path}[]`, field.fields]];
  if (field.kind === "blocks" || field.kind === "richText") return Object.entries(field.definitions ?? {}).map(([name, block]) => [`${path}[].${name}`, block.fields]);
  return [];
}

/**
 * Depth-first walk over a field map, visiting nested fields too.
 *
 * `path` is what an editor would say out loud — `blocks[].heading` rather than
 * `blocks.fields.heading`, and `parts[].quote.name` for a field of a block,
 * also in rich text — so it can be printed as-is.
 */
function walk(
  fields: FieldMap,
  visit: (key: string, field: AnyField, path: string, depth: number) => void,
  prefix = "",
  depth = 1,
): void {
  for (const [key, field] of Object.entries(fields)) {
    const path = prefix ? `${prefix}.${key}` : key;
    visit(key, field, path, depth);

    for (const [at, nested] of children(field, path)) walk(nested, visit, at, depth + 1);
  }
}

function countFields(fields: FieldMap): { counts: FieldCounts; depth: number } {
  const counts: FieldCounts = { top: Object.keys(fields).length, total: 0, required: 0 };
  let deepest = 1;

  walk(fields, (_key, field, _path, depth) => {
    counts.total++;
    if (field.required) counts.required++;
    if (depth > deepest) deepest = depth;
  });

  return { counts, depth: deepest };
}

export function schemaStats(site: Site): SchemaStats {
  const kinds = new Map<FieldKind, number>();
  const relations: RelationEdge[] = [];

  const totals: FieldCounts & { collections: number; singletons: number } = {
    collections: 0,
    singletons: 0,
    top: 0,
    total: 0,
    required: 0,
  };

  const tally = (fields: FieldMap, from: string, fromType: RelationEdge["fromType"]): void => {
    walk(fields, (_key, field, path) => {
      kinds.set(field.kind, (kinds.get(field.kind) ?? 0) + 1);

      if (field.kind === "relation") {
        relations.push({ from, fromType, path, to: field.collection, multiple: field.multiple ?? false });
      }
    });
  };

  const collections = Object.values(site.collections).map((def): CollectionStats => {
    const { counts, depth } = countFields(def.fields);
    tally(def.fields, def.name, "collection");

    totals.collections++;
    totals.top += counts.top;
    totals.total += counts.total;
    totals.required += counts.required;

    return {
      name: def.name,
      label: def.label,
      fields: counts,
      // The same resolution the editor sees, not the raw declaration: both keys
      // are optional in the model and fall back to a convention.
      titleField: resolveTitleField(def) ?? null,
      idField: resolveIdField(def) ?? null,
      listed: listedFields(def).length,
      sortable: def.sortable ?? false,
      depth,
    };
  });

  const singletons = Object.values(site.singletons).map((def): SingletonStats => {
    const { counts, depth } = countFields(def.fields);
    tally(def.fields, def.name, "singleton");

    totals.singletons++;
    totals.top += counts.top;
    totals.total += counts.total;
    totals.required += counts.required;

    return { name: def.name, label: def.label, fields: counts, depth };
  });

  return {
    collections,
    singletons,
    totals,
    kinds: [...kinds]
      .map(([kind, count]) => ({ kind, count }))
      .sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind)),
    relations,
  };
}
