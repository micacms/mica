/** The open documents, and the forms that Swift draws from them. */
import {
  acceptedFileTypes, type AnyField, BLOCK_KEY, type BlocksField, type Collection, type ContentSource, defaultValues, entryTitle, type FieldIssue, type FieldMap, humanise,
  isLocalizedObject, isRecord, readCollectionEntry, readSingleton, type RepeaterField, resolveIdField, resolveTitleField, richTextFeatures, rowFields,
  validateFields, wantedId, withEmptyValues,
} from "@micacms/core/internal";

import { inLanguage, t } from "@/lib/language";
import { placeOf } from "@/lib/location";
import type { ProseMirrorNode } from "@/lib/markdoc";

import { followTitle } from "./changes";
import { source } from "./files";
import { titlesFor } from "./lists";
import { type Data, definition, lockOf, site } from "./site";
import { firstImage, isImage, list, plainText, preview, type Titles } from "./words";

export interface Draft {
  name: string; id: string | null; fields: FieldMap; data: Data; titles: Titles; issues: FieldIssue[]; followsTitle: boolean;
  /** For an image or a block of a formatted text, which is open as a document of its own: its node, and its name in words. */
  piece?: { node: ProseMirrorNode; title: string };
}

export const drafts = new Map<number, Draft>();

let lastDraft = 0;
/** Gives the number of the document, for the calls from Swift. */
export function openDraft(draft: Draft): number {
  drafts.set(++lastDraft, draft);
  return lastDraft;
}

/** Opens an entry, a singleton (`id` null), or a new entry (`id` ""). Gives the number of the draft. */
export async function edit(name: string, id: string | null, original?: string) {
  const def = definition(name);
  if (original !== undefined) return copy(def as Collection, original);
  const stored = id === "" ? defaultValues(def.fields) : await readStored(name, id);
  // As in the editor: a singleton without a file starts from its defaults.
  const data = withEmptyValues(def.fields, stored ?? defaultValues(def.fields));
  return openDraft({ name, id: id === "" ? null : id, fields: def.fields, data, titles: await titlesFor(def.fields), issues: [], followsTitle: id === "" });
}

/** The values of a form as a text, for a form that cannot be a file yet, and the way back from it. */
export const keep = (number: number) => {
  const { data, followsTitle } = drafts.get(number)!;
  return JSON.stringify({ data, followsTitle });
};

export async function resume(name: string, id: string | null, kept: string) {
  const { fields } = definition(name), { data, followsTitle } = JSON.parse(kept) as { data: Data; followsTitle: boolean };
  return openDraft({ name, id, fields, data: withEmptyValues(fields, data), titles: await titlesFor(fields), issues: [], followsTitle });
}

/** Opens a new entry with the values of another one. Its title says that it is a copy, and its ID follows the title. */
async function copy(def: Collection, original: string) {
  const { fields, name } = def;
  const stored = await readStored(name, original);
  if (!stored) throw new Error(`"${original}" does not exist.`);
  const data = withEmptyValues(fields, stored);
  const mark = (text: unknown) => (typeof text === "string" && text ? `${text} (${t("copy")})` : text);
  const title = resolveTitleField(def), key = resolveIdField(def), old = title && data[title];
  if (title && ["text", "object"].includes(fields[title]!.kind)) data[title] = isRecord(old) ? Object.fromEntries(Object.entries(old).map(([locale, text]) => [locale, mark(text)])) : mark(old);
  if (key) data[key] = null;
  const draft: Draft = { name, id: null, fields, data, titles: await titlesFor(fields), issues: [], followsTitle: true };
  followTitle(draft);
  return openDraft(draft);
}

export const readStored = (name: string, id: string | null, from: ContentSource = source) =>
  id === null ? readSingleton(from, site.singletons[name]!, name) : readCollectionEntry(from, site.collections[name]!, name, id);

export const close = (draft: number) => void drafts.delete(draft);

export function form(draft: number) {
  const { name, id, fields, data, titles, piece, ...kept } = drafts.get(draft)!;
  const issues = kept.issues.map((one) => ({ ...one, message: inLanguage(one.message) }));
  if (piece) return { title: piece.title, nodes: nodes(fields, data, "", titles, issues, false) };
  const def = definition(name);
  const title = def.type === "collection" ? entryTitle(def, data) : def.label;
  const all = nodes(fields, data, "", titles, issues, !!lockOf(name)) as Array<{ id: string; locked: boolean }>;
  // The ID of a saved entry is its folder, and links point to it: the app does not rename it.
  const own = def.type === "collection" && id !== null ? resolveIdField(def) : undefined;
  return { title, nodes: all.map((one) => (one.id === own ? { ...one, locked: true } : one)) };
}

/**
 * The fields that still stop a publish, by the same check: without a value, or with a wrong one. A list and a translated
 * field are one each. The title comes first, because an entry without one cannot become a file.
 */
export function missing(number: number): string[] {
  const { name, fields, data } = drafts.get(number)!, def = definition(name), found = new Set<string>();
  const title = def.type === "collection" ? resolveTitleField(def) : undefined;
  if (def.type === "collection" && title && !wantedId(def, { [title]: data[title] })) found.add(title);
  const result = validateFields<Data>(fields, data, { enforceRequired: true });
  for (const issue of result.ok ? [] : result.issues) {
    let inside: FieldMap | undefined = fields, canAsk = true;
    const path: string[] = [];
    for (const key of issue.path.split(".")) {
      const field: AnyField | undefined = inside?.[key];
      if (!field) break;
      path.push(key);
      canAsk &&= !field.hidden && !field.readonly;
      inside = field.kind === "object" && !isLocalizedObject(field) ? field.fields : undefined;
    }
    // Mica makes the ID from the title.
    if (path.length && canAsk && !(def.type === "collection" && issue.path === resolveIdField(def))) found.add(path.join("."));
  }
  return [...found];
}

function nodes(fields: FieldMap, data: Data, at: string, titles: Titles, issues: FieldIssue[], locked: boolean): unknown[] {
  return Object.entries(fields).filter(([, field]) => !field.hidden).map(([key, field]) =>
    node(field, field.label ?? humanise(key), data[key], at ? `${at}.${key}` : key, titles, issues, locked));
}

export function node(field: AnyField, label: string, value: unknown, id: string, titles: Titles, issues: FieldIssue[], parentLocked: boolean) {
  const locked = parentLocked || !!field.readonly;
  const has = <K extends string>(key: K) => (key in field ? (field as unknown as Record<K, unknown>)[key] : undefined);
  const own = { ...issueAt(field, id, issues) };
  const base = {
    id, label, kind: field.kind as string, help: field.description, group: field.group, required: !!field.required, locked, ...own,
    placeholder: has("placeholder"), unit: has("unit"), integer: has("integer"), positive: Number(has("min") ?? -1) >= 0, withTime: has("includeTime"), multiple: has("multiple"),
    text: typeof value === "string" ? value : undefined,
    number: typeof value === "number" ? value : undefined,
    on: typeof value === "boolean" ? value : undefined,
  };
  switch (field.kind) {
    case "text":
    case "textarea":
      return { ...base, limit: field.maxLength, lines: has("rows") };
    case "number":
      return { ...base, least: field.min, most: field.max };
    case "date":
      return { ...base, earliest: field.min, latest: field.max };
    case "select":
      return { ...base, options: field.options, chosen: list(value) };
    case "relation":
      return { ...base, collection: field.collection, chosen: list(value) };
    case "tags":
      return { ...base, options: (field.suggestions ?? []).map((tag) => ({ value: tag, label: tag })), chosen: list(value) };
    case "color":
      return { ...base, options: (field.presets ?? []).map((color) => ({ value: color, label: color })) };
    case "media":
      return {
        ...base, alt: field.alt, types: acceptedFileTypes(field.accept), canAdd: field.multiple ? list(value).length < (field.max ?? Infinity) : list(value).length === 0,
        files: list(value).filter(isRecord).map((file, index) => ({ path: file["path"], url: file["url"], isImage: isImage.test(String(file["path"] ?? "")) || String(file["type"] ?? "").startsWith("image/"), alt: file["alt"] ?? "", issue: issues.find((one) => one.path === (field.multiple ? `${id}.${index}.alt` : `${id}.alt`))?.message })),
      };
    case "richText":
      return { ...base, features: richTextFeatures(field.toolbar), plain: plainText(field, base.text) };
    case "location": {
      const at = placeOf(value);
      return { ...base, latitude: at?.latitude, longitude: at?.longitude };
    }
    case "object":
      return { ...base, localized: isLocalizedObject(field), folds: field.collapsible, folded: field.collapsed, nodes: nodes(field.fields, isRecord(value) ? value : {}, id, titles, issues, locked) };
    case "repeater":
    case "blocks": {
      const rows = list(value);
      return {
        ...base,
        canAdd: rows.length < (field.max ?? Infinity), canRemove: rows.length > (field.min ?? 0), addLabel: field.addLabel,
        blocks: field.kind === "blocks" ? Object.entries(field.definitions ?? {}).map(([value, block]) => ({ value, label: block.label })) : undefined,
        asks: choiceOf(field, `${id}.${rows.length}`, titles, locked),
        rows: rows.map((row, index) => rowOf(field, isRecord(row) ? row : {}, index, `${id}.${index}`, titles, issues, locked)),
      };
    }
    default:
      return base;
  }
}

/** The field that a new row starts with: its name is one choice, so people choose first and the row comes with it. `id` is the path of the new row. */
function choiceOf(field: RepeaterField | BlocksField, id: string, titles: Titles, locked: boolean): unknown[] | undefined {
  const key = field.kind === "repeater" ? field.itemLabel : undefined, one = key !== undefined && field.kind === "repeater" ? field.fields[key] : undefined;
  if (!key || !one || (one.kind !== "relation" && one.kind !== "select") || one.multiple || one.hidden || one.readonly) return undefined;
  return [node(one, one.label ?? humanise(key), undefined, `${id}.${key}`, titles, [], locked)];
}

/** Names for the rows as they are now. The path of a row says only where it is, and the list must know which row moved. */
const rowKeys = new WeakMap<Data, string>();
let lastKey = 0;
function keyOf(row: Data) {
  if (!rowKeys.has(row)) rowKeys.set(row, `${++lastKey}`);
  return rowKeys.get(row)!;
}

/** A row as a line in the list: its title, what tells it apart from the others, and its only number, to change in place. */
export function rowOf(field: RepeaterField | BlocksField, row: Data, index: number, id: string, titles: Titles, issues: FieldIssue[], locked: boolean) {
  const fields = rowFields(field, row);
  const issue = issues.find((one) => one.path.startsWith(`${id}.`) || one.path === id)?.message;
  const key = keyOf(row);
  if (!fields) return { id, key, title: String(row[BLOCK_KEY] ?? "?"), summary: "", nodes: [], unknown: true, issue };
  const block = field.kind === "blocks" ? field.definitions![row[BLOCK_KEY] as string]! : undefined;
  const titleKey = field.kind === "blocks" ? block?.titleField : field.itemLabel;
  const inside = nodes(fields, row, id, titles, issues, locked) as Array<{ id: string; kind: string; nodes?: unknown[]; rows?: unknown[] }>;
  const title = titleKey ? preview(fields[titleKey], row[titleKey], titles) : "";
  const numbers = inside.filter((one) => one.kind === "number");
  const flat = inside.every((one) => !one.nodes && !one.rows);
  const quick = flat && numbers.length === 1 ? numbers : undefined;
  const summaryKeys = block?.summaryFields ?? Object.keys(fields).filter((key) => key !== titleKey && fields[key]!.kind === "text" && !fields[key]!.hidden);
  const summary = [title && block ? block.label : "", ...summaryKeys.map((key) => preview(fields[key], row[key], titles))].filter(Boolean).join(" · ");
  return { id, key, title: title || block?.label || `${index + 1}`, summary, thumbnail: firstImage(block?.thumbnailField ? { image: row[block.thumbnailField] } : row), nodes: inside, quick, issue };
}

/** The message at the field itself. A list or a group with a problem inside shows it at the inner field. */
function issueAt(field: AnyField, id: string, issues: FieldIssue[]) {
  const inside = issues.find((one) => one.path === id || (["select", "relation", "tags", "location", "richText"].includes(field.kind) && one.path.startsWith(`${id}.`)));
  return { issue: inside?.message };
}
