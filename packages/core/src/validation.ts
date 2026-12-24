/**
 * Zod derivation.
 *
 * Zod is an implementation detail: the DSL is the public API because a field
 * descriptor carries editorial semantics (labels, groups, widths, presets) that
 * a validator cannot express. This module projects descriptors onto Zod for the
 * stored shape: a media value names its file by a path, and a relation is an ID.
 */

import { z } from "zod";

import type { AnyField, BlocksField, FieldMap, RichTextField } from "./types.js";
import { textPattern } from "./pattern.js";
import { isValidId } from "./to-id.js";
import { needsRowKey, ROW_KEY } from "./row-key.js";
import { contentPath } from "./source.js";
import { readTextBlocks, textBlockMedia } from "./text-blocks.js";
import { BLOCK_KEY, isRecord } from "./walk.js";

/** Whether a path from the content root stays inside it. */
function insideContentRoot(path: string): boolean {
  try {
    contentPath(path);
    return true;
  } catch {
    return false;
  }
}

export interface SchemaOptions {
  /**
   * When false, `required` is not enforced and every field becomes nullable.
   *
   * Drafts use this: an editor must be able to save a half-finished entry and
   * come back tomorrow. Type and range rules still apply — only the presence
   * check is relaxed, and publishing re-validates strictly.
   */
  enforceRequired?: boolean;
  /**
   * When false, the `_key` of a repeater row is dropped. The keys name the rows'
   * rich-text files; a website's templates do not need them. Default: kept.
   */
  rowKeys?: boolean;
  /**
   * Resolves an image path the way a site framework does, such as Astro's
   * `image()`. `media({ accept: "image" })` then gives `{ src, alt }` with the
   * resolved image, ready for an image component.
   */
  image?: () => z.ZodType;
}

const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;

/* ------------------------------------------------------------------ */

/** Kinds whose empty state is a value, not null. */
function neverNull(field: AnyField): boolean {
  if (field.kind === "boolean" || field.kind === "object" || field.kind === "repeater" || field.kind === "blocks" || field.kind === "tags") return true;
  return "multiple" in field && field.multiple === true;
}

/** Kinds where an empty string from a form input means "not filled in". */
function blankIsEmpty(field: AnyField): boolean {
  switch (field.kind) {
    case "text":
    case "textarea":
    case "richText":
    case "email":
    case "url":
    case "id":
    case "color":
    case "date":
    case "select":
      return true;
    default:
      return false;
  }
}

function label(field: AnyField, key: string): string {
  return field.label ?? key;
}

/** A length limit in words an editor reads, with the current length: "Title can have at most 120 characters (now 134)." */
function lengthLimit(name: string, limit: "least" | "most", count: number) {
  const verb = limit === "least" ? "needs at least" : "can have at most";
  return (issue: { input?: unknown }): string => {
    const now = typeof issue.input === "string" ? ` (now ${issue.input.length})` : "";
    return `${name} ${verb} ${count} character${count === 1 ? "" : "s"}${now}.`;
  };
}

/** A list limit: "Gallery allows at most 5 items." */
function countLimit(name: string, limit: "least" | "most", count: number, noun: string): string {
  return `${name} ${limit === "least" ? "needs at least" : "allows at most"} ${count} ${noun}${count === 1 ? "" : "s"}.`;
}

/**
 * One media value: a file in the content repository, `{ path, alt }`, or a file
 * at a provider, `{ provider, id, … }`. A stored value can leave out `alt`.
 */
function mediaValue(
  alt: "required" | "optional" | undefined,
  name: string,
  options: SchemaOptions,
  path: z.ZodType,
  resolved: boolean,
): z.ZodType {
  const text = z.preprocess(
    (value) => (value === undefined || (typeof value === "string" && value.trim() === "") ? null : value),
    z.string({ error: `${name}: the alt text must be text.` }).trim().nullable(),
  );
  const properties = z.record(z.string(), z.unknown(), { error: `${name}: the properties must be an object.` }).optional();
  const word = (key: string) => z.string({ error: `${name} needs ${key}.` }).min(1, { error: `${name} needs ${key}.` });
  const size = (key: string) =>
    z.number({ error: `${name}: the ${key} must be a whole number above 0.` }).int().positive().optional();

  const file = z.object({ source: z.literal("file"), path, alt: text, properties });
  const external = z.object({
    source: z.literal("provider"),
    // A plugin gives a provider. Without one, Mica knows none.
    provider: word("a provider").refine(() => false, {
      error: (issue) => `${name}: Mica does not know the media provider "${String(issue.input)}".`,
    }),
    id: word("an ID"),
    alt: text,
    url: z.url({ protocol: /^https?$/, error: `${name} needs a web address that starts with http:// or https://.` }),
    type: word("a type"),
    width: size("width"),
    height: size("height"),
    properties,
  });
  // The key `provider` tells the two shapes apart, so that each one gives its own messages.
  const one = z
    .preprocess(
      (value) => (isRecord(value) ? { ...value, source: "provider" in value ? "provider" : "file" } : value),
      z.discriminatedUnion("source", [file, external], { error: `${name} must be a file: { "path": "…" }.` }),
    )
    .transform(({ source: _source, ...value }) => value as Record<string, unknown>);

  const checked =
    alt !== "required" || options.enforceRequired === false
      ? one
      : one.refine((value) => value["alt"] !== null, { message: `${name} needs alt text.`, path: ["alt"] });
  // A resolved image goes to an image component: `{ src, alt }`, and "" for no alt text.
  return resolved
    ? checked.transform((value) => ("path" in value ? { src: value["path"], alt: value["alt"] ?? "" } : value))
    : checked;
}

/** Whether a value has the shape of a GeoJSON Feature with a Point. The numbers in it can still be wrong. */
function isPointFeature(value: unknown): boolean {
  if (!isRecord(value) || value["type"] !== "Feature" || !isRecord(value["properties"])) return false;
  const geometry = value["geometry"];
  return isRecord(geometry) && geometry["type"] === "Point" && Array.isArray(geometry["coordinates"]) && geometry["coordinates"].length === 2;
}

/** A place. Another shape gives one message that names the shape; a wrong number gives its own message. */
function locationValue(name: string): z.ZodType {
  const within = (word: string, min: number, max: number) => {
    const range = `${name}: the ${word} must be between ${min} and ${max}.`;
    return z.number({ error: `${name}: the ${word} must be a number.` }).min(min, { error: range }).max(max, { error: range });
  };
  const shape = `${name} must be a GeoJSON Feature with a Point: { "type": "Feature", "geometry": { "type": "Point", "coordinates": [longitude, latitude] }, "properties": {} }.`;
  return z.custom(isPointFeature, { error: shape }).pipe(
    z.object({
      type: z.literal("Feature"),
      geometry: z.object({
        type: z.literal("Point"),
        coordinates: z.tuple([within("longitude", -180, 180), within("latitude", -90, 90)]),
      }),
      properties: z.looseObject({ zoom: within("zoom", 0, 22).optional() }),
    }),
  );
}

/**
 * One item of a `blocks()` field: `_block` names the block, whose fields the item holds. An item whose block the
 * field does not permit stays as it is in a draft, so that a save loses nothing; Publish and a build refuse it.
 */
export function blockItem(field: Pick<BlocksField, "definitions">, name: string, options: SchemaOptions): z.ZodType {
  const key = options.rowKeys === false ? {} : { [ROW_KEY]: z.string().optional().catch(undefined) };
  const known = Object.entries(field.definitions ?? {}).map(([block, def]) =>
    fieldsSchema(def.fields, options).extend({ ...key, [BLOCK_KEY]: z.literal(block) }),
  );
  const names = Object.keys(field.definitions ?? {});
  // The name of no block, because it is empty: the item itself is then the value of `item`.
  const other = z.object({ [BLOCK_KEY]: z.literal(""), item: z.unknown() });
  return z
    .preprocess(
      (value) => (isRecord(value) && !names.includes(value[BLOCK_KEY] as string) ? { [BLOCK_KEY]: "", item: value } : value),
      z.discriminatedUnion(BLOCK_KEY, [other, ...known], { error: `${name} must be a list of blocks.` }),
    )
    .transform((value: Record<string, unknown>, context) => {
      if (value[BLOCK_KEY] !== "") return value;
      if (options.enforceRequired !== false) {
        const block = (value["item"] as Record<string, unknown>)[BLOCK_KEY];
        const problem = typeof block === "string" && block !== "" ? `the block "${block}" is not permitted here` : `an item has no block name in \`${BLOCK_KEY}\``;
        context.addIssue({ code: "custom", message: `${name}: ${problem}. Permitted: ${names.join(", ")}.` });
      }
      return value["item"];
    });
}

/** The blocks in a rich text. A draft can hold a tag that Mica cannot read, so that a save loses nothing; Publish and a build refuse it. */
function checkTextBlocks(field: RichTextField, text: string, name: string, options: SchemaOptions, context: z.RefinementCtx): void {
  const { blocks, problems } = readTextBlocks(field, text);
  for (const [index, block] of blocks.entries()) {
    const result = fieldsSchema(block.fields, { enforceRequired: options.enforceRequired ?? true }).safeParse(textBlockMedia(block, ""));
    for (const issue of result.error?.issues ?? []) context.addIssue({ code: "custom", path: [index, ...issue.path], message: issue.message });
  }
  if (options.enforceRequired === false) return;
  for (const problem of problems) context.addIssue({ code: "custom", message: `${name}: ${problem}` });
}

/** The inner schema for a field, before nullability and defaults are applied. */
function innerSchema(
  field: AnyField,
  key: string,
  options: SchemaOptions,
): z.ZodType {
  const name = label(field, key);

  switch (field.kind) {
    case "text": {
      let schema = z.string({ error: `${name} must be text.` }).trim();
      if (field.minLength !== undefined) schema = schema.min(field.minLength, { error: lengthLimit(name, "least", field.minLength) });
      if (field.maxLength !== undefined) schema = schema.max(field.maxLength, { error: lengthLimit(name, "most", field.maxLength) });
      if (field.pattern) {
        schema = schema.regex(textPattern(field.pattern), field.patternMessage ?? `${name} does not have the expected form.`);
      }
      return schema;
    }

    case "textarea": {
      let schema = z.string({ error: `${name} must be text.` });
      if (field.minLength !== undefined) schema = schema.min(field.minLength, { error: lengthLimit(name, "least", field.minLength) });
      if (field.maxLength !== undefined) schema = schema.max(field.maxLength, { error: lengthLimit(name, "most", field.maxLength) });
      return schema;
    }

    case "richText": {
      let schema = z.string({ error: `${name} must be text.` });
      // maxLength counts the Markdoc source; generous limits are the point here.
      if (field.maxLength !== undefined) schema = schema.max(field.maxLength, { error: lengthLimit(name, "most", field.maxLength) });
      return field.blocks ? schema.superRefine((value, ctx) => checkTextBlocks(field, value, name, options, ctx)) : schema;
    }

    case "number": {
      let schema = z.number({ error: `${name} must be a number.` }).finite({ error: `${name} must be a number.` });
      if (field.integer) schema = schema.int({ error: `${name} must be a whole number.` });
      if (field.min !== undefined) schema = schema.min(field.min, { error: `${name} must be at least ${field.min}.` });
      if (field.max !== undefined) schema = schema.max(field.max, { error: `${name} must be at most ${field.max}.` });
      return schema;
    }

    case "boolean":
      return z.boolean({ error: `${name} must be yes or no.` });

    case "date": {
      const schema = field.includeTime
        ? z.iso.datetime({ offset: true, error: `${name} must be an ISO 8601 timestamp.` })
        : z.string().regex(CALENDAR_DATE, `${name} must be a date (YYYY-MM-DD).`);
      return schema.superRefine((value, ctx) => {
        if (Number.isNaN(Date.parse(value))) {
          ctx.addIssue({ code: "custom", message: `${name} is not a valid date.` });
          return;
        }
        if (field.min && compareDates(value, field.min) < 0) {
          ctx.addIssue({ code: "custom", message: `${name} must be on or after ${field.min}.` });
        }
        if (field.max && compareDates(value, field.max) > 0) {
          ctx.addIssue({ code: "custom", message: `${name} must be on or before ${field.max}.` });
        }
      });
    }

    case "email":
      return z.string().trim().toLowerCase().email(`${name} must be a valid email address.`);

    case "url":
      return z
        .string()
        .trim()
        .url(`${name} must be a valid URL.`)
        .refine(
          (value) => /^https?:\/\//i.test(value),
          `${name} must start with http:// or https://.`,
        );

    case "id":
      return z
        .string()
        .trim()
        .toLowerCase()
        .max(field.maxLength ?? 96, { error: lengthLimit(name, "most", field.maxLength ?? 96) })
        .refine(isValidId, `${name} may only contain lowercase letters, numbers and hyphens.`);

    case "select": {
      const values = field.options.map((option) => option.value);
      const one = z.string().refine((value) => values.includes(value), {
        message: `${name} must be one of: ${values.join(", ")}.`,
      });
      return field.multiple ? z.array(one, { error: `${name} must be a list.` }) : one;
    }

    case "color":
      return z.string().trim().regex(HEX_COLOR, `${name} must be a hex colour such as #1a2b3c.`);

    case "location":
      return locationValue(name);

    case "media": {
      const image = field.accept === "image" ? options.image?.() : undefined;
      const path =
        image ??
        z
          .string({ error: `${name} must be a file path.` })
          .min(1, { error: `${name} must be a file path.` })
          // A `..` from a hand edit would point the website's build at a file outside the content root.
          .refine(insideContentRoot, { error: `${name} must be a file inside the content root.` });
      const one = mediaValue(field.alt, name, options, path, image !== undefined);
      if (!field.multiple) return one;
      let list = z.array(one, { error: `${name} must be a list of files.` });
      if (field.max !== undefined) list = list.max(field.max, { error: countLimit(name, "most", field.max, "file") });
      return list;
    }

    case "relation": {
      const one = z.string({ error: `${name} must name an entry.` }).min(1, { error: `${name} must name an entry.` });
      return field.multiple ? z.array(one, { error: `${name} must be a list of entries.` }) : one;
    }

    case "object":
      return fieldsSchema(field.fields, options);

    case "repeater": {
      let row = fieldsSchema(field.fields, options);
      // A key that is not text is dropped; the next save writes a new one.
      if (options.rowKeys !== false && needsRowKey(field.fields)) row = row.extend({ [ROW_KEY]: z.string().optional().catch(undefined) });
      let list = z.array(row, { error: `${name} must be a list.` });
      if (field.min !== undefined) list = list.min(field.min, { error: countLimit(name, "least", field.min, "item") });
      if (field.max !== undefined) list = list.max(field.max, { error: countLimit(name, "most", field.max, "item") });
      return list;
    }

    case "blocks": {
      let list = z.array(blockItem(field, name, options), { error: `${name} must be a list.` });
      if (field.min !== undefined) list = list.min(field.min, { error: countLimit(name, "least", field.min, "block") });
      if (field.max !== undefined) list = list.max(field.max, { error: countLimit(name, "most", field.max, "block") });
      return list;
    }

    case "tags": {
      let one = z.string({ error: `${name}: a tag must be text.` }).trim().min(1, { error: `${name}: a tag cannot be empty.` });
      if (field.maxLength !== undefined) one = one.max(field.maxLength, { error: lengthLimit(`${name}: a tag`, "most", field.maxLength) });
      let list = z.array(one, { error: `${name} must be a list of tags.` });
      if (field.max !== undefined) list = list.max(field.max, { error: countLimit(name, "most", field.max, "tag") });
      return list.superRefine((values, ctx) => {
        const seen = new Set<string>();
        for (const value of values) {
          const key = value.toLowerCase();
          if (seen.has(key)) ctx.addIssue({ code: "custom", message: `${name} has the tag "${value}" twice.` });
          seen.add(key);
        }
      });
    }

    // A kind from a newer @micacms/astro: its value is kept as it is. Mica makes the collection read-only.
    default:
      return z.unknown();
  }
}

/**
 * Wraps a field schema with the coercion rules shared by every kind:
 * absent and blank values normalise to null, then nullability is applied.
 */
function fieldSchema(
  field: AnyField,
  key: string,
  options: SchemaOptions,
): z.ZodType {
  const name = label(field, key);
  const inner = innerSchema(field, key, options);

  const normalise = (value: unknown): unknown => {
    if (value === undefined) return null;
    if (value === null) return null;
    if (typeof value === "string" && blankIsEmpty(field) && value.trim() === "") return null;
    return value;
  };

  if (neverNull(field)) {
    // A missing multi-value field is an empty list, a missing object has empty fields, and a missing boolean is false, never its default (#221).
    const fallback: unknown = field.kind === "boolean" ? false : field.kind === "object" ? {} : [];
    // A required list needs one value; a boolean is never empty.
    const filled =
      field.required && options.enforceRequired !== false && field.kind !== "boolean"
        ? inner.refine((value) => !Array.isArray(value) || value.length > 0, {
            message: `${name} needs at least one ${field.kind === "tags" ? "tag" : field.kind === "repeater" ? "item" : field.kind === "blocks" ? "block" : "value"}.`,
          })
        : inner;
    return z.preprocess((value) => (normalise(value) === null ? fallback : value), filled);
  }

  if (field.required && options.enforceRequired !== false) {
    // The inner schema has to stay nullable so that a blank value reaches the
    // refinement and reports "X is required." rather than Zod's type error.
    return z.preprocess(
      normalise,
      inner.nullable().refine((value) => value !== null, { message: `${name} is required.` }),
    );
  }

  return z.preprocess(normalise, inner.nullable());
}

/**
 * A Zod object for a field map. Unknown keys are dropped, not rejected — so
 * removing a field from the model quietly retires it from existing payloads
 * instead of failing every entry written before the change.
 *
 * Returns a `ZodObject` rather than a bare `ZodType` so callers can `.extend`
 * it; the Astro integration adds entry metadata that way.
 */
export function fieldsSchema(
  fields: FieldMap,
  options: SchemaOptions = {},
): z.ZodObject<z.ZodRawShape> {
  // Built as a mutable record: Zod 4's `ZodRawShape` is readonly, and it is the
  // shape `z.object` accepts rather than the one a caller assembles.
  const shape: Record<string, z.ZodType> = {};
  for (const [key, field] of Object.entries(fields)) {
    shape[key] = fieldSchema(field, key, options);
  }
  return z.object(shape).strip();
}

/* ------------------------------------------------------------------ *
 * Result helpers
 * ------------------------------------------------------------------ */

export interface FieldIssue {
  /** Dotted path, with numeric segments for repeater rows: `gallery.0.caption`. */
  path: string;
  message: string;
}

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; issues: FieldIssue[] };

function toIssues(error: z.ZodError): FieldIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}

/**
 * Compares a date value with a bound. A bound without a time compares the
 * calendar date as written; a bound with a time compares the instants, so an
 * offset counts.
 */
export function compareDates(value: string, bound: string): number {
  if (CALENDAR_DATE.test(bound)) {
    const day = value.slice(0, 10);
    return day < bound ? -1 : day > bound ? 1 : 0;
  }
  return Math.sign(Date.parse(value) - Date.parse(bound));
}

/** Validates a payload against a field map and returns a flat issue list. */
export function validateFields<T = Record<string, unknown>>(
  fields: FieldMap,
  data: unknown,
  options: SchemaOptions = {},
): ValidationResult<T> {
  const result = fieldsSchema(fields, options).safeParse(data);
  if (result.success) return { ok: true, data: result.data as T };
  return { ok: false, issues: toIssues(result.error) };
}
