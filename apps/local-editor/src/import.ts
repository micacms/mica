/**
 * `mica import`: moves the entries of Astro content collections into Mica.
 *
 * It reads `.astro/data-store.json`, where Astro keeps every entry after its
 * own loader and schema ran, so one importer covers `glob()`, `file()`,
 * Markdown, MDX frontmatter, JSON and YAML alike. Each field of the Mica model
 * takes the field with the same name, unless `--map` names another; values are
 * converted to the stored form and written with the editor's own serializer.
 */

import { existsSync, readFileSync } from "node:fs";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  BLOCK_KEY,
  entryFiles,
  entryFolder,
  MEDIA_DIR,
  rowFields,
  serializeEntry,
  toId,
  validateFields,
  type AnyField,
  type FieldMap,
} from "@micacms/core/internal";
import { within } from "@micacms/core/node";
import { contentFiles, loadSchema } from "@micacms/runtime";

import { unflatten } from "./devalue.js";

/** The `--map` value for the Markdown body. Not `$body`: a shell would expand it. */
const BODY = "@body";

/** The `--map` value for the Astro id, or for one of its parts between the slashes: `@id`, `@id.1`, `@id.last`. */
const ID_PART = /^@id(?:\.(\d+|last))?$/;

/** Astro's marker for a path that `image()` resolves against the entry's file. */
const IMAGE_MARKER = "__ASTRO_IMAGE_";

export interface ImportOptions {
  /** The Mica content root. */
  root: string;
  /** The Astro project, which the entries' file paths are relative to. */
  project: string;
  /** Astro's data store from before Mica replaced the collections: `node_modules/.astro/data-store.json`. */
  store: string;
  /** `collection.targetField` (dots for fields in an object, and `.alt`) → source key; `@body` is the Markdown body, `@id.1` and `@id.last` are parts of the Astro id. Not inside repeater rows. */
  map?: Record<string, string>;
  /** Collection → the number field that gives the initial manual order. */
  order?: Record<string, string>;
  /** Only these collections and singletons; all that match by name when empty. */
  only?: string[];
  /** Where the images are that an entry names by a path which does not start at its own file. Relative to the project. */
  images?: string;
  /** Puts all files directly into the media library, not into a folder for each entry. */
  flat?: boolean;
}

export interface ImportResult {
  imported: Array<{ name: string; entries: number }>;
  problems: string[];
}

interface StoredEntry {
  id: string;
  data: Record<string, unknown>;
  body?: string;
  filePath?: string;
}

export class ImportError extends Error {
  override name = "ImportError";
}

export async function importCollections(options: ImportOptions): Promise<ImportResult> {
  try {
    return await importAll(options);
  } catch (error) {
    // Any refusal reads as one, not as a stack trace.
    if (error instanceof ImportError) throw error;
    throw new ImportError((error as Error).message, { cause: error });
  }
}

async function importAll(options: ImportOptions): Promise<ImportResult> {
  const { site } = await loadSchema(contentFiles({ root: options.root }));
  const astro = readStore(options.store);
  const result: ImportResult = { imported: [], problems: [] };
  const map = options.map ?? {};
  const placed = new Map<string, string>();

  const names = [...Object.keys(site.collections), ...Object.keys(site.singletons)].filter(
    (name) => astro.has(name) && (!options.only?.length || options.only.includes(name)),
  );
  for (const name of options.only ?? []) {
    if (!astro.has(name)) result.problems.push(`${name}: the data store has no collection with this name.`);
  }
  if (names.length === 0) throw new ImportError("No Astro collection has the name of a Mica collection or singleton.");

  // Before the first write, so that a refusal leaves nothing half done.
  for (const name of names) {
    const target = entryFolder(name);
    if (existsSync(within(options.root, target))) {
      throw new ImportError(`${target} exists in the content root. Delete it to import "${name}" again.`);
    }
    if (!site.singletons[name]) {
      const empty = astro.get(name)!.find((entry) => idOf(site.collections[name]!.fields, name, entry, map) === "");
      if (empty) throw new ImportError(`${name}: the Astro id "${empty.id}" gives no ID. Rename the entry first.`);
    }
  }

  for (const name of names) {
    const entries = astro.get(name)!;
    const singleton = site.singletons[name];
    const fields = (singleton ?? site.collections[name]!).fields;
    if (singleton && entries.length !== 1) {
      result.problems.push(`${name}: a singleton takes one entry, and the collection has ${entries.length}. Not imported.`);
      continue;
    }

    const used = new Set<string>();
    let bodyTaken = false;
    const ids = new Map<string, string>();
    const withImports: string[] = [];
    const written: Array<{ id: string; source: StoredEntry }> = [];

    for (const stored of entries) {
      const body = /\.mdx$/i.test(stored.filePath ?? "") ? withoutImports(stored.body) : stored.body;
      const entry = body === undefined ? stored : { ...stored, body };
      const id = idOf(fields, name, entry, map);
      if (!singleton && ids.has(id)) {
        result.problems.push(`${name}: "${entry.id}" and "${ids.get(id)}" both become "${id}". Not imported: "${entry.id}".`);
        continue;
      }
      ids.set(id, entry.id);

      const base = entryFolder(name, singleton ? undefined : id);
      const context: Context = { options, map, name, entry, base, id, used, problems: result.problems, copies: [], placed, body: false };
      const data = convertFields(fields, entry.data, "", context, singleton ? undefined : id);
      bodyTaken ||= context.body;
      if (context.body && body !== stored.body) withImports.push(id);

      const check = validateFields(fields, data);
      if (!check.ok) {
        for (const issue of check.issues) result.problems.push(`${name}/${id}: ${issue.path}: ${issue.message}`);
      }
      for (const [file, contents] of Object.entries(entryFiles(base, serializeEntry(fields, check.ok ? check.data : data)))) {
        await mkdir(path.dirname(within(options.root, file)), { recursive: true });
        await writeFile(within(options.root, file), contents);
      }
      for (const { from, to } of context.copies) {
        await mkdir(path.dirname(within(options.root, to)), { recursive: true });
        await copyFile(from, within(options.root, to));
      }
      written.push({ id, source: entry });
    }

    if (withImports.length > 0) {
      result.problems.push(`${name}: removed the import lines of MDX from ${withImports.join(", ")}. Look at the components in these texts: Markdoc does not run them.`);
    }

    const orderField = options.order?.[name];
    if (orderField) {
      const def = site.collections[name];
      if (!def?.sortable) result.problems.push(`${name}: --order needs a collection with \`sortable: true\`.`);
      else {
        const position = (item: { source: StoredEntry }) => {
          const value = Number(item.source.data[orderField]);
          return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
        };
        const order = [...written].sort((a, b) => position(a) - position(b)).map((item) => item.id);
        await writeFile(within(options.root, `${name}/_order.json`), `${JSON.stringify(order, null, 2)}\n`);
        used.add(orderField);
      }
    }

    if (!bodyTaken && entries.some((entry) => entry.body?.trim())) {
      result.problems.push(`${name}: not imported: the Markdown body. The model has no rich-text field \`body\`; map one with --map ${name}.<field>=@body.`);
    }
    const left = new Set(entries.flatMap((entry) => Object.keys(entry.data)).filter((key) => !used.has(key)));
    if (left.size > 0) result.problems.push(`${name}: not imported: ${[...left].join(", ")}. Map them with --map, or leave them out.`);
    result.imported.push({ name, entries: written.length });
  }

  return result;
}

/** The ID of an entry: from `--map <collection>.<id field>=…`, else from the whole Astro id. */
function idOf(fields: FieldMap, name: string, entry: StoredEntry, map: Record<string, string>): string {
  const key = Object.keys(fields).find((one) => fields[one]!.kind === "id");
  const mapped = key === undefined ? undefined : map[`${name}.${key}`];
  const value = mapped === undefined ? entry.id : mappedValue(mapped, entry);
  return toId(String(value ?? "").replace(/\//g, "-"));
}

/** What a `--map` value names in an entry: a part of its Astro id, or a key of its data. */
function mappedValue(mapped: string, entry: StoredEntry): unknown {
  const part = ID_PART.exec(mapped);
  if (!part) return mapped.split(".").reduce<unknown>((value, key) => (isRecord(value) ? value[key] : undefined), entry.data);
  if (part[1] === undefined) return entry.id;
  const parts = entry.id.split("/");
  return part[1] === "last" ? parts.at(-1) : parts[Number(part[1]) - 1];
}

/** An MDX text without its `import` lines, which Markdoc shows as text. Code blocks stay. */
function withoutImports(body: string | undefined): string | undefined {
  return body?.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[ \t]*$|^import\s+(?:[^"';]+?\s+from\s+)?["'][^"'\n]+["'];?[ \t]*(?:\n|$)/gm, (found, fence?: string) => (fence ? found : ""));
}

interface Context {
  options: ImportOptions;
  map: Record<string, string>;
  name: string;
  entry: StoredEntry;
  base: string;
  id: string;
  /** Top-level source keys that some field took. */
  used: Set<string>;
  problems: string[];
  copies: Array<{ from: string; to: string }>;
  /** With `flat`: the place of each source file in the library, for all entries. */
  placed: Map<string, string>;
  /** Whether a field took the Markdown body. */
  body: boolean;
}

function convertFields(
  fields: FieldMap,
  source: Record<string, unknown>,
  prefix: string,
  context: Context,
  id?: string,
): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(fields)) {
    const at = prefix ? `${prefix}.${key}` : key;
    if (field.kind === "id" && prefix === "" && id !== undefined) {
      const mapped = context.map[`${context.name}.${key}`];
      if (mapped !== undefined && !ID_PART.test(mapped)) context.used.add(mapped.split(".")[0]!);
      data[key] = id;
      continue;
    }
    data[key] = convert(field, read(source, at, key, context), at, context);
  }
  return data;
}

/** The source value for a target field: mapped, else the key of the same name. */
function read(source: Record<string, unknown>, at: string, key: string, context: Context): unknown {
  const mapped = context.map[`${context.name}.${at}`];
  if (mapped === BODY) {
    context.body = true;
    return context.entry.body?.trim() || null;
  }
  if (mapped !== undefined) {
    if (!ID_PART.test(mapped)) context.used.add(mapped.split(".")[0]!);
    return mappedValue(mapped, context.entry);
  }
  if (!at.includes(".")) context.used.add(key);
  return source[key];
}

function convert(field: AnyField, value: unknown, at: string, context: Context): unknown {
  const where = `${context.name}/${context.id}: ${at}`;
  switch (field.kind) {
    case "richText":
      // The body goes to the rich-text field named `body`, unless a map says otherwise.
      if (value == null && at === "body" && !(`${context.name}.body` in context.map) && context.entry.body?.trim()) {
        context.body = true;
        return context.entry.body.trim();
      }
      return value ?? null;
    case "date":
      return toDate(value, where, context, field.includeTime === true);
    case "relation": {
      const one = (item: unknown) => (isRecord(item) ? toId(String(item["id"] ?? "")) : typeof item === "string" ? toId(item) : null);
      return field.multiple ? (Array.isArray(value) ? value.map(one).filter(Boolean) : []) : one(value);
    }
    case "media": {
      const one = (item: unknown, index?: number) => {
        const stored = copyMedia(item, `${where}${index === undefined ? "" : `.${index}`}`, context);
        if (stored === null) return null;
        if (!field.alt) return { path: stored };
        const alt = context.map[`${context.name}.${at}.alt`];
        if (alt !== undefined) context.used.add(alt.split(".")[0]!);
        const text = alt === undefined ? null : alt.split(".").reduce<unknown>((v, p) => (isRecord(v) ? v[p] : undefined), context.entry.data);
        return { path: stored, alt: typeof text === "string" ? text : null };
      };
      if (field.multiple) return Array.isArray(value) ? value.map((item, index) => one(item, index)).filter((item) => item !== null) : [];
      return one(value);
    }
    case "location": {
      // Astro sites often keep a place as `{ lat, lng }`. Another value goes on as it is, and the check of the entry reports it.
      if (!isRecord(value) || typeof value["lat"] !== "number" || typeof value["lng"] !== "number") return value ?? null;
      const zoom = value["zoom"];
      return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [value["lng"], value["lat"]] },
        properties: typeof zoom === "number" ? { zoom } : {},
      };
    }
    case "object": {
      // A map can fill an object from flat keys, for example `blog.seo.title=metaTitle`.
      const mapped = Object.keys(context.map).some((key) => key.startsWith(`${context.name}.${at}.`));
      return isRecord(value) || mapped ? convertFields(field.fields, isRecord(value) ? value : {}, at, context) : null;
    }
    case "repeater":
      return Array.isArray(value)
        ? value.map((row, index) => (isRecord(row) ? convertFields(field.fields, row, `${at}.${index}`, { ...context, map: {} }) : {}))
        : [];
    case "blocks":
      // An item that names no permitted block goes on as it is, and the check of the entry reports it.
      return Array.isArray(value)
        ? value.map((item, index) => {
            const inner = rowFields(field, item);
            if (!inner || !isRecord(item)) return item;
            return { [BLOCK_KEY]: item[BLOCK_KEY], ...convertFields(inner, item, `${at}.${index}`, { ...context, map: {} }) };
          })
        : [];
    case "select":
      return field.multiple ? (Array.isArray(value) ? value : []) : (value ?? null);
    case "tags": {
      // Astro sites keep tags as a list, or sometimes as one comma-separated string.
      const list = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
      // Validation refuses a tag twice in any case: keep the first spelling.
      const seen = new Set<string>();
      return list
        .map((tag) => String(tag).trim())
        .filter((tag) => tag !== "" && !seen.has(tag.toLowerCase()) && seen.add(tag.toLowerCase()));
    }
    case "boolean":
      return typeof value === "boolean" ? value : (field.default ?? false);
    case "number":
      return typeof value === "number" ? value : value == null ? null : Number(value);
    default:
      return value instanceof Date ? value.toISOString() : (value ?? null);
  }
}

/**
 * A date as `YYYY-MM-DD`, or a full ISO timestamp for `date({ includeTime: true })`.
 * JavaScript reads `2022-07-08` as midnight in UTC, but `Jul 08 2022` as midnight
 * on this computer: `localDay` finds the day that the author wrote.
 */
function toDate(value: unknown, where: string, context: Context, withTime: boolean): string | null {
  if (value == null || value === "") return null;
  const parsed =
    value instanceof Date
      ? value
      : typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)
        ? new Date(value.length === 10 ? `${value}T00:00:00Z` : value)
        : new Date(`${String(value)} UTC`);
  if (Number.isNaN(parsed.getTime())) {
    context.problems.push(`${where}: "${String(value)}" is not a date.`);
    return null;
  }
  if (withTime) return parsed.toISOString();
  return (value instanceof Date && localDay(value)) || parsed.toISOString().slice(0, 10);
}

/** The day on this computer, when the date is midnight here and not in UTC. */
function localDay(date: Date): string | null {
  const midnightUtc = date.getTime() % 86_400_000 === 0;
  const midnightHere = date.getHours() === 0 && date.getMinutes() === 0 && date.getSeconds() === 0 && date.getMilliseconds() === 0;
  if (midnightUtc || !midnightHere) return null;
  return [String(date.getFullYear()).padStart(4, "0"), ...[date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, "0"))].join("-");
}

/** Copies a media file into the media library, by default into the folder of the entry, and gives the stored path. */
function copyMedia(value: unknown, where: string, context: Context): string | null {
  if (typeof value !== "string" || value === "") return null;
  const raw = value.startsWith(IMAGE_MARKER) ? value.slice(IMAGE_MARKER.length) : value;
  if (/^[a-z]+:\/\//i.test(raw)) {
    context.problems.push(`${where}: "${raw}" is a URL. Download the file and add it in the editor.`);
    return null;
  }
  const { project, images } = context.options;
  const candidates = [
    // A path from the root is one of the project, or of the website, whose files are in `public/`.
    ...(raw.startsWith("/") ? [path.join(project, raw), path.join(project, "public", raw)] : [path.resolve(project, path.dirname(context.entry.filePath ?? "."), raw)]),
    ...(images ? [path.join(path.resolve(project, images), raw)] : []),
  ];
  const from = candidates.find((file) => existsSync(file));
  if (from === undefined) {
    context.problems.push(`${where}: the file "${raw}" does not exist.`);
    return null;
  }
  if (context.options.flat) return `/${placeFlat(from, context)}`;
  const taken = new Set(context.copies.map((copy) => path.posix.basename(copy.to)));
  let name = path.basename(from);
  for (let n = 2; taken.has(name); n++) name = `${path.parse(from).name}-${n}${path.extname(from)}`;
  const to = `${MEDIA_DIR}/${context.base}/${name}`;
  context.copies.push({ from, to });
  return `/${to}`;
}

/** The place of a file directly in the library. The same file has one place, and a name that is taken gets the ID of the entry. */
function placeFlat(from: string, context: Context): string {
  const { placed, options, id } = context;
  const before = placed.get(from);
  if (before) return before;
  const { name, ext } = path.parse(from);
  const taken = new Set([...placed.values()].map((to) => to.toLowerCase()));
  const isFree = (to: string): boolean => !taken.has(to.toLowerCase()) && !existsSync(within(options.root, to));
  let to = `${MEDIA_DIR}/${name}${ext}`;
  if (!isFree(to)) to = `${MEDIA_DIR}/${id}-${name}${ext}`;
  for (let n = 2; !isFree(to); n++) to = `${MEDIA_DIR}/${id}-${name}-${n}${ext}`;
  placed.set(from, to);
  context.copies.push({ from, to });
  return to;
}

/** Collection name → its entries, from Astro's data store. */
function readStore(file: string): Map<string, StoredEntry[]> {
  if (!existsSync(file)) {
    throw new ImportError(`There is no data store at ${file}. Run \`npx astro sync\` before Mica replaces the collections, and keep a copy.`);
  }
  const root = unflatten(JSON.parse(readFileSync(file, "utf8")) as unknown[]);
  if (!(root instanceof Map)) throw new ImportError(`${file} is not an Astro data store.`);
  const collections = new Map<string, StoredEntry[]>();
  for (const [name, entries] of root) {
    if (typeof name !== "string" || name.includes("::") || !(entries instanceof Map)) continue;
    collections.set(name, [...entries.values()] as StoredEntry[]);
  }
  return collections;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date);
}

/** The result as a person or an agent reads it. */
export function formatImport(result: ImportResult): string {
  const lines = result.imported.map(({ name, entries }) => `  imported ${name}: ${entries} ${entries === 1 ? "entry" : "entries"}`);
  for (const problem of result.problems) lines.push(`  check    ${problem}`);
  lines.push("", "Next: run `npx mica check`, and compare the website with the version before.");
  return `${lines.join("\n")}\n`;
}
