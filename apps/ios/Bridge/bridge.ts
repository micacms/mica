/**
 * Mica's core for the app. It turns the model and the content into forms that Swift draws, and the forms into files.
 * Everything here follows from the model: no website is named, and no field is special.
 */
import {
  acceptedFileTypes, addressLocale, analyseChanges, BLOCK_KEY, collectionIds, compareEntries, declaresDocument, defaultValues, documentLinks, documentPath, entryDataPath, entryFiles, entryFolder, entryTitle, fileUses,
  folderForUpload, humanise, isLocalizedObject, isMediaPath, isRecord, labelEntry, MEDIA_DIR, MEDIA_FILE_TYPE_NAMES, MEDIA_FILE_TYPES, newRowKey, needsRowKey, ORDER_FILE, ownerOfPath, pagePlaceholders, pageUrl,
  readCollectionEntry, readManifest, readOrder, readReadableCollection, readReferenceIndex, readSingleton, resolveIdField, resolveTitleField, ROW_KEY,
  rowFields, scanSite, serializeEntry, singleValue, toId, uploadFolder, validateFields, withEmptyValues,
  type AnyField, type BlocksField, type Collection, type ContentChange, type ContentSource, type FieldIssue, type FieldMap, type MediaField, type Referrer,
  richTextFeatures, type RepeaterField, type RichTextField, type Singleton, type Site,
} from "@micacms/core/internal";

// The Mica editor's own reader and writer, so that both write the same file for the same text.
import { linkProblem } from "@/lib/links";
import { filterChoices, filterEntries, filterKind } from "@/lib/list-view";
import { inLanguage } from "./messages";
// The Mica server's own check of an upload, so that both take the same files.
import { detectFileType, isAccepted, SVG_TYPE, VIDEO_TYPE } from "@runtime/lib/file-type";
import { readMarkdoc, TEXT_BLOCK, toMarkdoc, type ProseMirrorNode } from "@/lib/markdoc";

/** What Swift gives: the files of the content folder. */
declare const native: {
  read(path: string): string | null;
  list(path: string): Array<{ name: string; type: "file" | "directory" }>;
  exists(path: string): boolean;
  /** The folders and documents of these parts, as `path\0stamp\0…`. A folder has no stamp. The stamp of a file changes with it. */
  look(parts: string[]): string;
  /** Reads these files at the same time, so that `read` has them at once. */
  fetch(paths: string[]): void;
};

/** The version of the core, which scripts/bundle.sh sets. */
declare const MICA_VERSION: string;
const version = () => MICA_VERSION;

type Data = Record<string, unknown>;
/** The titles of the entries that a relation can point to, by the collection and the ID. */
type Titles = Map<string, Map<string, string>>;

/* ---------------------------------------------------------------- The files */

/**
 * The documents of the website, for the engine that reads all of them: `look` finds what changed, and only that is read
 * again. The engine with the open documents has none, and reads its few files from the disk.
 */
interface Memory {
  stamps: Map<string, string>;
  folders: Map<string, Array<{ name: string; type: "file" | "directory" }>>;
  texts: Map<string, { stamp: string; text: string | null }>;
  entries: Map<string, Map<string, { stamp: string; entry: { id: string; data: Data } | null }>>;
}
let memory: Memory | null = null;

function look() {
  const names = [...Object.keys(site.collections), ...Object.keys(site.singletons)];
  const next: Memory = { stamps: new Map(), folders: new Map(names.map((name) => [name, []])), texts: memory?.texts ?? new Map(), entries: memory?.entries ?? new Map() };
  const found = native.look(names).split("\0");
  for (let at = 0; at + 1 < found.length; at += 2) {
    const path = found[at]!, stamp = found[at + 1]!, slash = path.lastIndexOf("/");
    next.folders.get(path.slice(0, slash))?.push({ name: path.slice(slash + 1), type: stamp ? "file" : "directory" });
    if (stamp) next.stamps.set(path, stamp);
    // Two levels: an entry can have other folders, and they are not in the memory.
    else if (path.indexOf("/") === slash) next.folders.set(path, []);
  }
  for (const path of next.texts.keys()) if (!next.stamps.has(path)) next.texts.delete(path);
  memory = next;
  known.clear();
  native.fetch([...next.stamps].filter(([path, stamp]) => /\.(json|mdoc)$/.test(path) && next.texts.get(path)?.stamp !== stamp).map(([path]) => path));
}

const source: ContentSource = {
  origin: "the phone",
  async read(path) {
    const stamp = memory?.stamps.get(path);
    if (!memory || !stamp) return native.read(path);
    const old = memory.texts.get(path);
    if (old?.stamp === stamp) return old.text;
    const text = native.read(path);
    memory.texts.set(path, { stamp, text });
    return text;
  },
  list: async (path) => memory?.folders.get(path) ?? native.list(path),
};

/** `readReadableCollection` of the core. With a memory, it parses only the entries that changed. */
async function readable(def: Collection): ReturnType<typeof readReadableCollection> {
  const { name } = def, now = memory;
  if (!now) return readReadableCollection(source, def, name);
  const kept = now.entries.get(name) ?? new Map<string, { stamp: string; entry: { id: string; data: Data } | null }>();
  now.entries.set(name, kept);
  const ids = await collectionIds(source, name);
  const stampOf = (id: string) => now.folders.get(`${name}/${id}`)!.map((file) => `${file.name} ${now.stamps.get(`${name}/${id}/${file.name}`) ?? ""}`).join("\n");
  const stamps = new Map(ids.map((id) => [id, stampOf(id)]));
  const changed = new Set(ids.filter((id) => kept.get(id)?.stamp !== stamps.get(id)));
  const order = `${name}/${ORDER_FILE}`;
  const fresh = await readReadableCollection({
    ...source,
    read: async (path) => (path === order ? null : source.read(path)),
    list: async (path) => (path === name ? [...changed].map((id) => ({ name: id, type: "directory" as const })) : source.list(path)),
  }, def, name);
  for (const id of kept.keys()) if (!stamps.has(id)) kept.delete(id);
  for (const id of changed) kept.set(id, { stamp: stamps.get(id)!, entry: null });
  for (const { id, data } of fresh.entries) kept.get(id)!.entry = { id, data };
  // One that Mica cannot read gets another try the next time.
  for (const { id } of fresh.unreadable) kept.delete(id);
  // The order as the core has it: first what the file names, then the others.
  const left = new Set(ids);
  const first = ((await readOrder(source, name)) ?? []).filter((id): id is string => typeof id === "string" && left.delete(id));
  return { entries: [...first, ...left].flatMap((id, position) => { const entry = kept.get(id)?.entry; return entry ? [{ ...entry, position }] : []; }), unreadable: fresh.unreadable };
}

let site: Site;
let readOnly: Map<string, string>;
/** The language of the app, for the messages of the validation. */
let language = "en";

const definition = (name: string): Collection | Singleton => {
  const def = site.collections[name] ?? site.singletons[name];
  if (!def) throw new Error(`The model has no "${name}".`);
  return def;
};
const lockOf = (name: string) => readOnly.get(`${name in site.collections ? "collections" : "singletons"}.${name}`);

/* ---------------------------------------------------------------- Lists */

/** Another language for the app. The open documents keep their problems in English: `form` translates them. */
const speak = (appLanguage: string) => void (language = appLanguage);

function open(manifest: string, appLanguage: string) {
  language = appLanguage;
  ({ site, readOnly } = readManifest(JSON.parse(manifest)));
  const part = (def: Collection | Singleton) => ({
    name: def.name, label: def.label, help: def.description, collection: def.type === "collection",
    single: "labelSingular" in def ? def.labelSingular : undefined, locked: lockOf(def.name),
    // As in the editor: people arrange a list only while it shows that order.
    sortable: def.type === "collection" && def.sortable === true && (def.defaultSort?.field ?? "position") === "position" && def.defaultSort?.direction !== "desc" && !lockOf(def.name),
    place: firstField(def.fields, (field) => field.kind === "location")?.join("."),
    // For a new entry from a photo. One picture tells more about an entry than a gallery.
    photo: (firstField(def.fields, (field) => takesImage(field) && !(field as MediaField).multiple) ?? firstField(def.fields, takesImage))?.join("."),
    date: firstField(def.fields, (field) => field.kind === "date" && !field.readonly)?.join("."),
  });
  const targets = targetsOf({});
  for (const def of [...Object.values(site.collections), ...Object.values(site.singletons)]) targetsOf(def.fields, targets);
  const locales = site.locales ? [...new Set([site.defaultLocale ?? site.locales[0]!, ...site.locales])] : [];
  return { label: site.label, locales, targets: [...targets], parts: [...Object.values(site.collections), ...Object.values(site.singletons)].map(part) };
}

const takesImage = (field: AnyField) => field.kind === "media" && !field.readonly && acceptedFileTypes(field.accept).includes("image");

/** The path of the first field that `fits`, also in a group; not in a list, which can have many. */
function firstField(fields: FieldMap, fits: (field: AnyField) => boolean): string[] | undefined {
  for (const [key, field] of Object.entries(fields)) {
    if (field.hidden) continue;
    if (fits(field)) return [key];
    const inside = field.kind === "object" && !isLocalizedObject(field) ? firstField(field.fields, fits) : undefined;
    if (inside) return [key, ...inside];
  }
  return undefined;
}

/** The latitude and the longitude of a stored place. */
function placeOf(value: unknown): [number, number] | undefined {
  const at = isRecord(value) && isRecord(value["geometry"]) ? value["geometry"]["coordinates"] : undefined;
  return Array.isArray(at) && typeof at[0] === "number" && typeof at[1] === "number" ? [at[1], at[0]] : undefined;
}

/** The entries of a collection as the editor lists them: the title, and the values of the `listed` fields. `filters` has what the editor can filter by. */
async function entries(name: string) {
  const def = site.collections[name]!;
  const { entries, unreadable } = await readable(def);
  const titles = await titlesFor(def.fields);
  const title = resolveTitleField(def);
  const offered = Object.entries(def.fields).filter(([key, field]) => key !== title && field.listed && !field.hidden);
  const shown = offered.filter(([, field]) => field.listed === true);
  const place = firstField(def.fields, (field) => field.kind === "location");
  const all = entries.sort(compareEntries(def)).map((entry) => ({ ...entry, title: entryTitle(def, entry.data) }));
  return {
    entries: all.map((entry) => ({
      id: entry.id,
      title: entry.title,
      summary: shown.map(([key, field]) => preview(field, entry.data[key], titles)).filter(Boolean).join(" · "),
      thumbnail: firstImage(entry.data),
      at: place && placeOf(place.reduce<unknown>((value, key) => (isRecord(value) ? value[key] : undefined), entry.data)),
    })),
    unreadable: unreadable.map((entry) => entry.id),
    filters: offered.flatMap(([key, field]) => {
      const kind = filterKind(field);
      if (!kind) return [];
      let choices = filterChoices(all, key, field);
      if (kind === "boolean") choices = choices.map((one) => ({ ...one, label: inLanguage(one.label, language) }));
      if (field.kind === "relation") choices = choices.map(({ value }) => ({ value, label: titles.get(field.collection)?.get(value) ?? value })).sort((a, b) => a.label.localeCompare(b.label, language));
      return [{ key, label: field.label ?? humanise(key), choices }];
    }),
  };
}

/** The IDs of the entries that have each of these values. */
async function matching(name: string, filters: Record<string, string>) {
  const def = site.collections[name]!;
  const { entries } = await readable(def);
  return filterEntries(entries.map((entry) => ({ ...entry, title: "" })), filters, def.fields).map(({ id }) => id);
}

/**
 * The values that the other entries of a collection have most in a field, the most frequent one first. `id` is the path of
 * the field in the document, and a number in it stands for each row. One use says nothing yet.
 */
async function often(name: string, id: string, own: string | null) {
  const def = site.collections[name];
  if (!def) return [];
  const keys = id.split("."), counts = new Map<string, number>();
  const read = (value: unknown, at: number): unknown[] => {
    if (at === keys.length) return list(value);
    if (Array.isArray(value)) return /^\d+$/.test(keys[at]!) ? value.flatMap((row) => read(row, at + 1)) : [];
    return isRecord(value) ? read(value[keys[at]!], at + 1) : [];
  };
  for (const entry of (await readable(def)).entries) {
    // An entry counts once, also when several of its rows have the value.
    if (entry.id !== own) for (const value of new Set(read(entry.data, 0))) if (typeof value === "string" && value) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts].filter(([, count]) => count > 1).sort((a, b) => b[1] - a[1]).map(([value]) => value);
}

/** The titles that this engine has: the engine with the open documents gets them from the other one. */
const known: Titles = new Map();
const know = (titles: Record<string, Array<{ value: string; label: string }>>) => {
  for (const [name, all] of Object.entries(titles)) known.set(name, new Map(all.map(({ value, label }) => [value, label])));
};

/** The titles of what the relations in these fields can point to. */
async function titlesFor(fields: FieldMap): Promise<Titles> {
  for (const name of targetsOf(fields)) if (!known.has(name)) await choices(name);
  return known;
}

/** The names of the collections that the relations in these fields point to. */
function targetsOf(fields: FieldMap, found = new Set<string>()): Set<string> {
  for (const field of Object.values(fields)) {
    if (field.kind === "relation") found.add(field.collection);
    if (field.kind === "object" || field.kind === "repeater") targetsOf(field.fields, found);
    if (field.kind === "blocks" || field.kind === "richText") for (const block of Object.values(field.definitions ?? {})) targetsOf(block.fields, found);
  }
  return found;
}

/** What a relation to this collection can point to. */
async function choices(name: string) {
  const def = site.collections[name];
  if (!known.has(name)) {
    known.set(name, new Map(def
      ? (await readable(def)).entries.map(({ id, data }) => [id, entryTitle(def, data)])
      : ((await readReferenceIndex(source, name)) ?? []).map(({ id, title }) => [id, title])));
  }
  return [...known.get(name)!].map(([value, label]) => ({ value, label }));
}

/* ---------------------------------------------------------------- The open document */

interface Draft {
  name: string; id: string | null; fields: FieldMap; data: Data; titles: Titles; issues: FieldIssue[]; followsTitle: boolean;
  /** For an image or a block of a formatted text, which is open as a document of its own: its node, and its name in words. */
  piece?: { node: ProseMirrorNode; title: string };
}
const drafts = new Map<number, Draft>();
let lastDraft = 0;

/** Opens an entry, a singleton (`id` null), or a new entry (`id` ""). Gives the number of the draft. */
async function edit(name: string, id: string | null, original?: string) {
  const def = definition(name);
  if (original !== undefined) return copy(def as Collection, original);
  const stored = id === "" ? defaultValues(def.fields) : await readStored(name, id);
  // As in the editor: a singleton without a file starts from its defaults.
  const data = withEmptyValues(def.fields, stored ?? defaultValues(def.fields));
  drafts.set(++lastDraft, { name, id: id === "" ? null : id, fields: def.fields, data, titles: await titlesFor(def.fields), issues: [], followsTitle: id === "" });
  return lastDraft;
}

/** The values of a form as a text, for a form that cannot be a file yet, and the way back from it. */
const keep = (number: number) => {
  const { data, followsTitle } = drafts.get(number)!;
  return JSON.stringify({ data, followsTitle });
};
async function resume(name: string, id: string | null, kept: string) {
  const { fields } = definition(name), { data, followsTitle } = JSON.parse(kept) as { data: Data; followsTitle: boolean };
  drafts.set(++lastDraft, { name, id, fields, data: withEmptyValues(fields, data), titles: await titlesFor(fields), issues: [], followsTitle });
  return lastDraft;
}

/** Opens a new entry with the values of another one. Its title says that it is a copy, and its ID follows the title. */
async function copy(def: Collection, original: string) {
  const { fields, name } = def;
  const stored = await readStored(name, original);
  if (!stored) throw new Error(`"${original}" does not exist.`);
  const data = withEmptyValues(fields, stored);
  const mark = (text: unknown) => (typeof text === "string" && text ? `${text} (${inLanguage("copy", language)})` : text);
  const title = resolveTitleField(def), key = resolveIdField(def), old = title && data[title];
  if (title && ["text", "object"].includes(fields[title]!.kind)) data[title] = isRecord(old) ? Object.fromEntries(Object.entries(old).map(([locale, text]) => [locale, mark(text)])) : mark(old);
  if (key) data[key] = null;
  const draft: Draft = { name, id: null, fields, data, titles: await titlesFor(fields), issues: [], followsTitle: true };
  followTitle(draft);
  drafts.set(++lastDraft, draft);
  return lastDraft;
}

const readStored = (name: string, id: string | null) =>
  id === null ? readSingleton(source, site.singletons[name]!, name) : readCollectionEntry(source, site.collections[name]!, name, id);

const close = (draft: number) => void drafts.delete(draft);

function form(draft: number) {
  const { name, id, fields, data, titles, piece, ...kept } = drafts.get(draft)!;
  const issues = kept.issues.map((one) => ({ ...one, message: inLanguage(one.message, language) }));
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
function missing(number: number): string[] {
  const { name, fields, data } = drafts.get(number)!, def = definition(name), found = new Set<string>();
  const title = def.type === "collection" ? resolveTitleField(def) : undefined;
  if (def.type === "collection" && title && (!toId(entryTitle(def, data)) || entryTitle(def, data) === "Untitled")) found.add(title);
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

function node(field: AnyField, label: string, value: unknown, id: string, titles: Titles, issues: FieldIssue[], parentLocked: boolean) {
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
      return { ...base, latitude: at?.[0], longitude: at?.[1] };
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
        rows: rows.map((row, index) => rowOf(field, isRecord(row) ? row : {}, index, `${id}.${index}`, titles, issues, locked)),
      };
    }
    default:
      return base;
  }
}

/** A row as a line in the list: its title, what tells it apart from the others, and its only number, to change in place. */
function rowOf(field: RepeaterField | BlocksField, row: Data, index: number, id: string, titles: Titles, issues: FieldIssue[], locked: boolean) {
  const fields = rowFields(field, row);
  const issue = issues.find((one) => one.path.startsWith(`${id}.`) || one.path === id)?.message;
  if (!fields) return { id, title: String(row[BLOCK_KEY] ?? "?"), summary: "", nodes: [], unknown: true, issue };
  const block = field.kind === "blocks" ? field.definitions![row[BLOCK_KEY] as string]! : undefined;
  const titleKey = field.kind === "blocks" ? block?.titleField : field.itemLabel;
  const inside = nodes(fields, row, id, titles, issues, locked) as Array<{ id: string; kind: string; nodes?: unknown[]; rows?: unknown[] }>;
  const title = titleKey ? preview(fields[titleKey], row[titleKey], titles) : "";
  const numbers = inside.filter((one) => one.kind === "number");
  const flat = inside.every((one) => !one.nodes && !one.rows);
  const quick = flat && numbers.length === 1 ? numbers[0] : undefined;
  const summaryKeys = block?.summaryFields ?? Object.keys(fields).filter((key) => key !== titleKey && fields[key]!.kind === "text" && !fields[key]!.hidden);
  const summary = [title && block ? block.label : "", ...summaryKeys.map((key) => preview(fields[key], row[key], titles))].filter(Boolean).join(" · ");
  return { id, title: title || block?.label || `${index + 1}`, summary, thumbnail: firstImage(row), nodes: inside, quick, issue };
}

/** The message at the field itself. A list or a group with a problem inside shows it at the inner field. */
function issueAt(field: AnyField, id: string, issues: FieldIssue[]) {
  const inside = issues.find((one) => one.path === id || (["select", "relation", "tags", "location", "richText"].includes(field.kind) && one.path.startsWith(`${id}.`)));
  return { issue: inside?.message };
}

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === null || value === undefined ? [] : [value]);

/** A value as one short text, for a list or a comparison. */
/** One for each form, because a new one is slow. */
const dateFormats = new Map<string, Intl.DateTimeFormat>();

/** A stored date in words, as the editor shows it: a day has no time zone, and a time is the one of the phone. */
function dateText(value: string, withTime: boolean): string {
  const isDay = /^\d{4}-\d{2}-\d{2}$/.test(value), date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const key = `${language} ${isDay} ${withTime}`;
  if (!dateFormats.has(key)) dateFormats.set(key, new Intl.DateTimeFormat(language, { dateStyle: "medium", ...(isDay ? { timeZone: "UTC" } : withTime ? { timeStyle: "short" } : {}) }));
  return dateFormats.get(key)!.format(date);
}

function preview(field: AnyField | undefined, stored: unknown, titles: Titles): string {
  if (!field) return "";
  const value = singleValue(field, stored);
  const kind = isLocalizedObject(field) && field.kind === "object" ? Object.values(field.fields)[0]! : field;
  if (kind.kind === "select") return list(value).map((one) => kind.options.find((option) => option.value === one)?.label ?? String(one)).join(", ");
  if (kind.kind === "relation") return list(value).map((one) => titles.get(kind.collection)?.get(String(one)) ?? String(one)).join(", ");
  if (kind.kind === "date") return typeof value === "string" ? dateText(value, kind.includeTime === true) : "";
  if (kind.kind === "number") return typeof value === "number" ? `${value}${kind.unit ? ` ${kind.unit}` : ""}` : "";
  if (kind.kind === "boolean") return value === true ? "✓" : "✗";
  if (kind.kind === "media") return list(value).filter(isRecord).map((file) => String(file["path"] ?? file["id"] ?? "").split("/").at(-1)! + (file["alt"] ? ` (${String(file["alt"])})` : "")).join(", ");
  if (kind.kind === "location") return isRecord(value) && isRecord(value["geometry"]) ? (value["geometry"]["coordinates"] as number[]).toReversed().join(", ") : "";
  if (Array.isArray(value)) return value.filter((one) => typeof one === "string").join(", ");
  return typeof value === "string" ? value.trim() : "";
}

/** A formatted text as a person reads it, without the signs of Markdoc. A source with parts that the editor cannot show stays as it is. */
const plainTexts = new Map<string, string>();
function plainText(field: RichTextField, source: string | undefined): string {
  if (!source) return "";
  const known = plainTexts.get(source);
  if (known !== undefined) return known;
  const { unsupported, doc } = readMarkdoc(source, field);
  const read = (node: ProseMirrorNode, lead = ""): string => {
    if (node.type === "text") return node.text ?? "";
    if (node.type === "hardBreak") return "\n";
    if (node.type === "image") return `[${String(node.attrs?.["alt"] || "image")}]`;
    if (node.type === TEXT_BLOCK) return `[${field.definitions?.[String(node.attrs?.["name"])]?.label ?? String(node.attrs?.["name"])}]`;
    if (node.type === "tableRow") return (node.content ?? []).map((one) => read(one)).join(" | ");
    if (node.type === "bulletList" || node.type === "orderedList") {
      const sign = (index: number) => (node.type === "bulletList" ? "• " : `${Number(node.attrs?.["start"] ?? 1) + index}. `);
      return (node.content ?? []).map((item, index) => sign(index) + (item.content ?? []).map((one) => read(one, `${lead}  `)).join(`\n${lead}  `)).join(`\n${lead}`);
    }
    const inside = (node.content ?? []).map((one) => read(one, lead));
    return inside.join(node.type === "paragraph" || node.type === "heading" || node.type === "codeBlock" ? "" : `\n${lead}`);
  };
  const text = unsupported.length > 0 ? source.trim() : read(doc).trim();
  if (plainTexts.size > 200) plainTexts.clear();
  plainTexts.set(source, text);
  return text;
}

function firstImage(data: unknown): string | undefined {
  for (const value of Array.isArray(data) ? data : isRecord(data) ? Object.values(data) : []) {
    if (isRecord(value) && typeof value["path"] === "string" && /\.(jpe?g|png|webp|avif|gif)$/i.test(value["path"])) return value["path"];
    if (Array.isArray(value) && isRecord(value[0]) && "path" in value[0]) return firstImage(value);
  }
  return undefined;
}

/* ---------------------------------------------------------------- Changes to the open document */

/** The field, the object that holds its value, and its key there. */
function find(draft: Draft, id: string) {
  let fields: FieldMap = draft.fields;
  let holder: Data = draft.data;
  const path = id.split(".");
  for (;;) {
    const key = path.shift()!;
    const field = fields[key];
    if (!field) throw new Error(`The model has no field "${id}".`);
    if (path.length === 0) return { field, holder, key };
    if (field.kind === "object") {
      holder = (holder[key] ??= {}) as Data;
      fields = field.fields;
    } else {
      holder = (holder[key] as Data[])[Number(path.shift())]!;
      fields = rowFields(field as RepeaterField, holder)!;
    }
  }
}

function set(number: number, id: string, value: unknown) {
  const draft = drafts.get(number)!;
  const { field, holder, key } = find(draft, id);
  // An empty input is no value, as in the editor.
  holder[key] = typeof value === "string" && value.trim() === "" ? null : value;
  if (field.kind === "id") draft.followsTitle = false;
  followTitle(draft);
}

/** A new entry's ID follows the field that the model names, until somebody changes the ID. */
function followTitle(draft: Draft) {
  if (!draft.followsTitle) return;
  for (const [idKey, idField] of Object.entries(draft.fields)) {
    if (idField.kind !== "id" || !idField.from) continue;
    const from = singleValue(draft.fields[idField.from], draft.data[idField.from]);
    draft.data[idKey] = typeof from === "string" && from.trim() ? toId(from, idField.maxLength) : null;
  }
}

/** The document of a formatted text; `locked` says what the text has that a document cannot hold. */
function richText(number: number, id: string) {
  const { field, holder, key } = find(drafts.get(number)!, id);
  const { unsupported, doc } = readMarkdoc(holder[key] as string | null, field as RichTextField);
  const blocks = Object.entries((field as RichTextField).definitions ?? {}).map(([value, block]) => ({ value, label: block.label }));
  return { doc, locked: unsupported, blocks };
}
/** The Markdoc of a document, without a change to the draft: to check that Swift can give a text back as it was. */
const markdoc = (number: number, id: string, doc: ProseMirrorNode) => toMarkdoc(doc, find(drafts.get(number)!, id).field as RichTextField);
const setRichText = (number: number, id: string, doc: ProseMirrorNode) => set(number, id, markdoc(number, id, doc));

/* ---------------------------------------------------------------- Images and blocks in a formatted text */

/** An image has the form of a media field, so that it has the same photos, library and description. */
const imageFields = (path: string): FieldMap => path && !isMediaPath(path)
  // The app cannot replace an image of another website, but its description can change.
  ? { alt: { kind: "text", label: inLanguage("What the image shows", language), required: true } }
  : ({ image: { kind: "media", label: inLanguage("Image", language), accept: "image", alt: "required", required: true } });
/** The description as the text keeps it: one line, without the square brackets that would end it. */
const oneLine = (text: unknown) => String(text ?? "").replace(/\s+/g, " ").trim().replaceAll("[", "(").replaceAll("]", ")");
/** Markdown keeps a space or a letter outside ASCII percent-encoded. The converter encodes the path again. */
function pathOf(src: unknown): string {
  try {
    const path = decodeURI(String(src ?? ""));
    if (isMediaPath(path)) return path;
  } catch { /* Not encoded. */ }
  return String(src ?? "");
}
const blockOf = (number: number, id: string, name: unknown) => {
  const { definitions } = find(drafts.get(number)!, id).field as RichTextField;
  const block = definitions?.[String(name)];
  if (!block) throw new Error(`The text does not permit the block "${String(name)}".`);
  return { block, definitions: definitions! };
};

const newBlock = (number: number, id: string, name: string) => ({ type: TEXT_BLOCK, attrs: { name, values: defaultValues(blockOf(number, id, name).block.fields), source: null } });

/** What the text shows for an image or a block, with the first problem that Publish would refuse. */
function card(number: number, id: string, { type, attrs = {} }: ProseMirrorNode) {
  if (type === "image") return { title: String(attrs["alt"] ?? ""), summary: "", thumbnail: pathOf(attrs["src"]) };
  const { block, definitions } = blockOf(number, id, attrs["name"]);
  const result = validateFields<Data>(block.fields, attrs["values"] as Data, { enforceRequired: true });
  const row = { ...(attrs["values"] as Data), [BLOCK_KEY]: attrs["name"] };
  const { title, summary, thumbnail } = rowOf({ kind: "blocks", blocks: Object.keys(definitions), definitions }, row, 0, "", drafts.get(number)!.titles, [], true);
  return { title, summary, thumbnail, issue: result.ok ? undefined : inLanguage(result.issues[0]!.message, language) };
}

/** Opens an image or a block of a text as a document of its own. `piece` then gives its node after each change. */
async function editPiece(number: number, id: string, node: ProseMirrorNode) {
  const { name, id: entry } = drafts.get(number)!;
  const { type, attrs = {} } = node;
  const isImage = type === "image";
  const path = pathOf(attrs["src"]);
  const fields = isImage ? imageFields(path) : blockOf(number, id, attrs["name"]).block.fields;
  const data: Data = isImage && "alt" in fields ? { alt: attrs["alt"] ?? "" } : isImage ? { image: path ? { path, alt: attrs["alt"] || null } : null } : (attrs["values"] as Data);
  const title = isImage ? inLanguage("Image", language) : blockOf(number, id, attrs["name"]).block.label;
  drafts.set(++lastDraft, { name, id: entry, fields, data, titles: await titlesFor(fields), issues: [], followsTitle: false, piece: { node, title } });
  if (!isImage || path) piece(lastDraft);
  return lastDraft;
}

/** The node of an open image or block; null for an image without a file or a description. */
function piece(number: number): ProseMirrorNode | null {
  const draft = drafts.get(number)!, { fields, data } = draft, { node } = draft.piece!;
  const isImage = node.type === "image";
  const result = validateFields<Data>(fields, data, { enforceRequired: isImage });
  draft.issues = result.ok ? [] : result.issues;
  // The tag is written again.
  if (!isImage) return { ...node, attrs: { ...node.attrs, values: data, source: null } };
  const image = isRecord(data["image"]) ? data["image"] : { path: node.attrs?.["src"], alt: data["alt"] };
  const alt = oneLine(image["alt"]);
  return result.ok && alt ? { type: "image", attrs: { src: image["path"], alt } } : null;
}

const setLocation = (number: number, id: string, latitude: number, longitude: number) => {
  const { holder, key } = find(drafts.get(number)!, id);
  const old = holder[key];
  const properties = isRecord(old) && isRecord(old["properties"]) ? old["properties"] : {};
  const round = (degrees: number) => Math.round(degrees * 1e6) / 1e6;
  holder[key] = { type: "Feature", geometry: { type: "Point", coordinates: [round(longitude), round(latitude)] }, properties };
};

const rowsOf = (number: number, id: string) => {
  const { field, holder, key } = find(drafts.get(number)!, id);
  return { field: field as RepeaterField | BlocksField, rows: (holder[key] ??= []) as Data[] };
};

function addRow(number: number, id: string, block: string | null) {
  const { field, rows } = rowsOf(number, id);
  const row: Data = block === null ? {} : { [BLOCK_KEY]: block };
  const fields = rowFields(field, row)!;
  const taken = new Set(rows.map((one) => String(one[ROW_KEY])));
  rows.push({ ...(field.kind === "blocks" || needsRowKey(fields) ? { [ROW_KEY]: newRowKey(taken) } : {}), ...row, ...defaultValues(fields) });
}
/** Puts a copy of a row after it. */
function copyRow(number: number, id: string, index: number) {
  const { rows } = rowsOf(number, id), row = JSON.parse(JSON.stringify(rows[index])) as Data;
  if (ROW_KEY in row) row[ROW_KEY] = newRowKey(new Set(rows.map((one) => String(one[ROW_KEY]))));
  rows.splice(index + 1, 0, row);
}
/** Gives the row, for `putRow`: a person can take the step back. */
const removeRow = (number: number, id: string, index: number) => rowsOf(number, id).rows.splice(index, 1)[0];
const putRow = (number: number, id: string, index: number, row: Data) => void rowsOf(number, id).rows.splice(index, 0, row);
/** `to` is the place in the list after the row is taken out. */
const moveRow = (number: number, id: string, from: number, to: number) => {
  const { rows } = rowsOf(number, id);
  rows.splice(to, 0, ...rows.splice(from, 1));
};

/** Puts a file at a place of a media field. The other data of the use, such as the alt text, stays. `path` null takes the file away. */
function setFile(number: number, id: string, index: number, path: string | null) {
  const { field, holder, key } = find(drafts.get(number)!, id);
  const files = list(holder[key]) as Data[];
  index = Math.min(index, files.length);
  if (path === null) files.splice(index, 1);
  else if (files[index] && "path" in files[index]) files[index] = { ...files[index], path };
  // A file at a provider has a size and an address of its own: only its alt text fits the new file.
  else files[index] = { path, ...(files[index]?.["alt"] ? { alt: files[index]["alt"] } : {}) };
  holder[key] = (field as MediaField).multiple ? files : (files[0] ?? null);
}
/** Gives the file, for `putFile`: a person can take the step back. */
function takeFile(number: number, id: string, index: number) {
  const { field, holder, key } = find(drafts.get(number)!, id);
  const files = [...(list(holder[key]) as Data[])];
  const [file] = files.splice(index, 1);
  holder[key] = (field as MediaField).multiple ? files : null;
  return file ?? null;
}
function putFile(number: number, id: string, index: number, file: Data) {
  const { field, holder, key } = find(drafts.get(number)!, id);
  const files = [...(list(holder[key]) as Data[])];
  files.splice(index, 0, file);
  holder[key] = (field as MediaField).multiple ? files : file;
}
function setAlt(number: number, id: string, index: number, alt: string) {
  const { field, holder, key } = find(drafts.get(number)!, id);
  const files = (list(holder[key]) as Data[]).map((file, at) => (at === index ? { ...file, alt: alt.trim() === "" ? null : alt } : file));
  holder[key] = (field as MediaField).multiple ? files : files[0];
}

/**
 * The path for a new photo in the media library, by the rule of the editor. `removed` has the deleted files that are
 * not published yet: with the path of one, the new photo would be a change of that file.
 */
async function newPhotoPath(number: number, removed: string[]) {
  const { name, data } = drafts.get(number)!, def = definition(name);
  return freePath(number, toId(def.type === "collection" ? entryTitle(def, data) : def.name).slice(0, 80) || "photo", "jpg", removed);
}

/**
 * What to do with a file from the device: `path` is its place in the library, by its own name; `isPhoto` says that it
 * must become a photo first, as one from the camera; `problem` says why it cannot come. `head` has its first bytes.
 */
async function newFile(number: number, id: string, fileName: string, head: number[], removed: string[]) {
  return fileFor((find(drafts.get(number)!, id).field as MediaField).accept, fileName, head, (stem, extension) => freePath(number, stem, extension, removed));
}
/** The same for a file that nothing uses yet: it goes to the top of the library. */
const newLibraryFile = (fileName: string, head: number[], removed: string[]) => fileFor(undefined, fileName, head, (stem, extension) => freeIn(MEDIA_DIR, stem, extension, removed));
const newLibraryPhoto = (name: string, removed: string[]) => freeIn(MEDIA_DIR, stemOf(name), "jpg", removed);
const stemOf = (fileName: string) => toId(fileName.replace(/\.[^.]*$/, "")).slice(0, 80) || "upload";

async function fileFor(accept: MediaField["accept"], fileName: string, head: number[], pathFor: (stem: string, extension: string) => Promise<string>) {
  const type = detectFileType(new Uint8Array(head), fileName);
  if (type?.mimeType === VIDEO_TYPE) return { problem: "video" };
  if (!type || type.mimeType === SVG_TYPE) return { problem: "unknown" };
  // Websites cannot show HEIC, and a JPEG of a camera has the place where it was taken.
  const isPhoto = ["image/heic", "image/jpeg"].includes(type.mimeType);
  if (!isAccepted(isPhoto ? "image/jpeg" : type.mimeType, accept)) return { problem: "accept" };
  if (isPhoto) return { isPhoto };
  return { type: typeOf(`.${type.extension}`), path: await pathFor(stemOf(fileName), type.extension) };
}

async function freePath(number: number, stem: string, extension: string, removed: string[]) {
  const { name, id } = drafts.get(number)!;
  const def = definition(name);
  const own = uploadFolder(name, def.type === "collection" ? (id ?? undefined) : undefined);
  const known = (await source.list(`media/${name}`)).length > 0 ? [`/media/${name}/x`] : [];
  return freeIn(folderForUpload(known, own), stem, extension, removed);
}

async function freeIn(folder: string, stem: string, extension: string, removed: string[]) {
  const taken = new Set([...(await source.list(folder)).map((file) => `/${folder}/${file.name}`), ...removed].map((path) => path.toLowerCase()));
  for (let suffix = 1; ; suffix++) {
    const path = `/${folder}/${stem}${suffix === 1 ? "" : `-${suffix}`}.${extension}`;
    if (!taken.has(path.toLowerCase())) return path;
  }
}

/* ---------------------------------------------------------------- Save and publish */

/**
 * The files to write for a draft, by the rules of a draft: a required value can be missing. A wrong value gives no
 * files; the form then shows the problem. A document that says the same as before gives no files either, and one that
 * says the same as `published` gets those texts back: a file that a person wrote can have another order of the keys.
 */
async function save(number: number, published: Record<string, string> = {}) {
  const draft = drafts.get(number)!;
  const def = definition(draft.name);
  if (lockOf(draft.name)) throw new Error("This part is read-only.");
  const result = validateFields<Data>(draft.fields, draft.data, { enforceRequired: false });
  draft.issues = result.ok ? [] : result.issues;
  if (!result.ok) return { ok: false, id: draft.id, files: {}, remove: [] };

  if (def.type === "collection" && draft.id === null) {
    const base = toId(entryTitle(def, result.data));
    // Without a title there is nothing to save yet.
    if (!base || entryTitle(def, result.data) === "Untitled") return { ok: true, id: null, files: {}, remove: [] };
    const taken = new Set(await collectionIds(source, draft.name));
    const key = resolveIdField(def);
    const wanted = (key && typeof result.data[key] === "string" ? result.data[key] : base) as string;
    let id = wanted;
    for (let suffix = 2; taken.has(id); suffix++) id = `${wanted}-${suffix}`;
    draft.id = id;
    draft.followsTitle = false;
    if (key) result.data[key] = draft.data[key] = id;
  }
  const folder = entryFolder(draft.name, draft.id ?? undefined);
  const now = native.read(entryDataPath(draft.name, draft.id ?? undefined));
  let written = entryFiles(folder, serializeEntry(draft.fields, result.data, now === null ? {} : JSON.parse(now)));
  if (isSame(written, await asWritten(def, draft.id, publishedSource(published)))) written = published;
  const files = Object.fromEntries(Object.entries(written).filter(([path, text]) => native.read(path) !== text));
  // As the Mica server: the text of an empty field goes, and a text that the model does not know stays.
  const stored = JSON.parse(written[entryDataPath(draft.name, draft.id ?? undefined)]!) as Data;
  const remove = native.list(folder).filter(({ name }) => name.endsWith(".mdoc") && !(`${folder}/${name}` in written) && declaresDocument(draft.fields, documentPath(name), stored)).map(({ name }) => `${folder}/${name}`);
  return { ok: true, id: draft.id, files, remove };
}

const publishedSource = (texts: Record<string, string>): ContentSource => ({
  origin: "the website",
  read: async (path) => texts[path] ?? null,
  list: async () => Object.keys(texts).map((path) => ({ name: path.split("/").at(-1)!, type: "file" as const })),
});

/** The files of a document as Mica writes them; null when it is not there, or not correct. */
async function asWritten(def: Collection | Singleton, id: string | null, from: ContentSource): Promise<Record<string, string> | null> {
  const folder = entryFolder(def.name, id ?? undefined), text = await from.read(entryDataPath(def.name, id ?? undefined));
  if (text === null) return null;
  const data = def.type === "collection" ? await readCollectionEntry(from, def, def.name, id!) : await readSingleton(from, def, def.name);
  const result = data && validateFields<Data>(def.fields, withEmptyValues(def.fields, data), { enforceRequired: false });
  return result && result.ok ? entryFiles(folder, serializeEntry(def.fields, result.data, JSON.parse(text))) : null;
}
const isSame = (a: Record<string, string> | null, b: Record<string, string> | null) =>
  a !== null && b !== null && Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([path, text]) => b[path] === text);

/** What changed in a saved document since `before`, the published files of its folder. */
async function review(name: string, id: string | null, before: Record<string, string>) {
  const def = definition(name);
  const now = await readStored(name, id);
  const old = publishedSource(before);
  const then = id === null ? await readSingleton(old, def as Singleton, name) : await readCollectionEntry(old, def as Collection, name, id);
  if (!now) return { title: then && def.type === "collection" ? entryTitle(def, then) : (id ?? def.label), isNew: false, isRemoved: true, changes: [] };
  return {
    title: def.type === "collection" ? entryTitle(def, now) : def.label,
    isNew: then === null,
    isRemoved: false,
    isSame: isSame(await asWritten(def, id, source), await asWritten(def, id, old)),
    changes: then === null ? [] : compare(def.fields, then, now, [], await titlesFor(def.fields)),
  };
}

/** Two versions of a document that two people changed: `before` of each change is theirs, and `after` is mine. */
async function versions(name: string, id: string | null, theirs: Record<string, string>, mine: Record<string, string>) {
  const def = definition(name);
  const read = (texts: Record<string, string>) => id === null ? readSingleton(publishedSource(texts), def as Singleton, name) : readCollectionEntry(publishedSource(texts), def as Collection, name, id);
  const [a, b] = [await read(theirs), await read(mine)];
  const one = b ?? a;
  return { title: one && def.type === "collection" ? entryTitle(def, one) : (id ?? def.label), isNew: false, isRemoved: !b, changes: a && b ? compare(def.fields, a, b, [], await titlesFor(def.fields)) : [] };
}

/**
 * What Publish refuses, by the rules of the Mica editor: the messages of each document, such as `team/anna`, `home/` or
 * `team/_order.json`, and of each other file by its path.
 */
async function check(changes: ContentChange[]) {
  const found: Record<string, string[]> = {};
  for (const { path, issues } of (await analyseChanges(site, source, changes)).validation.problems) {
    const owner = ownerOfPath(site, path);
    const key = owner.kind === "entry" ? `${owner.collection}/${owner.id}` : owner.kind === "singleton" ? `${owner.name}/` : owner.kind === "order" ? `${owner.collection}/${ORDER_FILE}` : path;
    (found[key] ??= []).push(...issues.map((one) => inLanguage(one.message, language)));
  }
  return found;
}

/** A document in words: "Person: Anna". */
const nameOf = (one: Referrer) => (one.kind === "entry" ? labelEntry(site.collections[one.collection]!, one.id, one.title) : one.title);

/** What a removal of an entry touches: who links to it, and the files of the library that only it uses. */
async function removal(name: string, id: string) {
  const isIt = (one: Referrer) => one.kind === "entry" && one.collection === name && one.id === id;
  const referrers: string[] = [];
  await scanSite(site, source, ({ referrer, def, data }) => {
    if (!isIt(referrer) && documentLinks(def.fields, data).some((link) => link.kind === "relation" && link.collection === name && link.id === id)) referrers.push(nameOf(referrer));
  }, { unreadable: () => {} });
  const { isKnown, files } = await uses();
  return { referrers, folder: entryFolder(name, id), files: isKnown ? Object.keys(files).filter((path) => files[path]!.by.every((one) => one.part === name && one.id === id) && native.exists(path.slice(1))).map((path) => path.slice(1)) : [] };
}

/** The path of the page of a document on the website, in `locale` or in the default one; null without a page. A draft can have another value for a part of the address than the website. */
async function page(name: string, id: string | null, locale: string | null, isDraft: boolean) {
  const { url } = definition(name);
  if (url && isDraft && pagePlaceholders(url).some((part) => part !== "id" && !(part === "locale" && site.locales))) return null;
  const data = url && id !== null ? await readStored(name, id) : null;
  if (!url || (id !== null && !data)) return null;
  return pageUrl(url, id ?? undefined, data ?? undefined, addressLocale(site, locale));
}

/* ---------------------------------------------------------------- The media library */

const typeOf = (name: string) => MEDIA_FILE_TYPE_NAMES.find((type) => MEDIA_FILE_TYPES[type].extensions.includes(name.split(".").at(-1)!.toLowerCase()));
const isImage = new RegExp(`\\.(?:${MEDIA_FILE_TYPES.image.extensions.join("|")})$`, "i");

/** The files that the Mica editor lists. Others, such as an SVG, belong to the code of the website. */
const isListed = (name: string) => typeOf(name) !== undefined || /\.(docx?|xlsx?|txt)$/i.test(name);

/** The files of the library, folder by folder. `folder` is in words: "Team › Anna". `type` is as in the model, such as `pdf`. */
function library() {
  const found: Array<{ path: string; name: string; folder: string; type: string | undefined }> = [];
  const walk = (at: string, folder: string) => {
    const items = native.list(at).filter((item) => !item.name.startsWith(".")).sort((a, b) => a.name.localeCompare(b.name, language, { numeric: true }));
    for (const { name, type } of items) if (type === "file" && isListed(name)) found.push({ path: `/${at}/${name}`, name, folder, type: typeOf(name) });
    for (const { name, type } of items) {
      if (type !== "directory") continue;
      const word = (at === MEDIA_DIR && (site.collections[name] ?? site.singletons[name])?.label) || humanise(name);
      walk(`${at}/${name}`, folder ? `${folder} › ${word}` : word);
    }
  };
  walk(MEDIA_DIR, "");
  return found;
}

/** The files that open documents use, by their number, also when they are not saved. */
const filesOf = (numbers: number[]) => numbers.flatMap((number) => {
  const { fields, data } = drafts.get(number)!;
  return documentLinks(fields, data).flatMap((link) => (link.kind !== "relation" && link.path !== null ? [{ number, path: `/${link.path}` }] : []));
});

/** Where each file of the library is used, and its descriptions there. `isKnown` is false when a use can be missing. */
async function uses() {
  const found = await fileUses(site, source);
  const files: Record<string, { by: Array<{ part: string; id: string | null; title: string }>; alts: string[] }> = {};
  for (const [path, by] of found.uses) {
    files[path] = { by: [...by].map((one) => (one.kind === "entry" ? { part: one.collection, id: one.id, title: nameOf(one) } : { part: one.name, id: null, title: one.title })), alts: [...(found.alts.get(path) ?? [])] };
  }
  // A field that this version of the core does not know can use a file too.
  return { files, isKnown: found.unreadable.length === 0 && readOnly.size === 0 };
}

/** The same for the files of open documents that are not saved. */
const usesOf = (numbers: number[]) => filesOf(numbers).map(({ number, path }) => {
  const { name, id, data, piece } = drafts.get(number)!, def = definition(name);
  return { path, by: { part: name, id: def.type === "collection" ? (id ?? "") : null, title: def.type === "collection" ? labelEntry(def, id ?? "", piece ? (id ?? "") : entryTitle(def, data)) : def.label } };
});

/** The folder in the library of the document that is open: its files come first in a list. */
function ownFolder(number: number) {
  const { name, id } = drafts.get(number)!;
  return `/${uploadFolder(name, id ?? undefined)}/`;
}

/* ---------------------------------------------------------------- The order of a list */

/** The order file of a collection, with these entries first. */
async function order(name: string, ids: string[]) {
  const all = await collectionIds(source, name);
  return { path: `${name}/${ORDER_FILE}`, text: `${JSON.stringify([...ids, ...all.filter((id) => !ids.includes(id))], null, 2)}\n` };
}

/** The order of a collection as a change: its titles before and now. */
async function reviewOrder(name: string, before: string | null, after?: string | null) {
  const def = site.collections[name]!;
  const { entries } = await readable(def);
  const titles = new Map(entries.map((entry) => [entry.id, entryTitle(def, entry.data)]));
  const names = (ids: unknown[] | null) => (ids ?? [...titles.keys()].sort()).map((id) => titles.get(String(id)) ?? String(id)).join(", ");
  const as = (text: string | null) => readOrder({ ...source, read: async () => text }, name).catch(() => null);
  const [then, now] = [await as(before), after === undefined ? await readOrder(source, name) : await as(after)];
  return { title: def.label, isNew: false, isRemoved: false, changes: [{ label: inLanguage("Order", language), before: names(then), after: names(now) }] };
}

interface Change { label: string; before: string; after: string }

function compare(fields: FieldMap, a: Data, b: Data, at: string[], titles: Titles): Change[] {
  return Object.entries(fields).flatMap(([key, field]) => {
    const [before, after] = [a[key], b[key]];
    if (field.hidden || JSON.stringify(before) === JSON.stringify(after)) return [];
    const label = [...at, field.label ?? humanise(key)];
    if (field.kind === "object") return compare(field.fields, isRecord(before) ? before : {}, isRecord(after) ? after : {}, label, titles);
    if (field.kind === "repeater" || field.kind === "blocks") {
      const [x, y] = [list(before) as Data[], list(after) as Data[]];
      if (x.length !== y.length) return [{ label: label.join(" › "), before: `${x.length}`, after: `${y.length}` }];
      return y.flatMap((row, index) => {
        const inner = rowFields(field, row);
        const title = rowOf(field, row, index, "", titles, [], true).title;
        return inner ? compare(inner, x[index]!, row, [...at, title], titles) : [];
      });
    }
    if (field.kind === "richText") {
      const [x, y] = [before, after].map((text) => plainText(field, typeof text === "string" ? text : undefined));
      // Only the format changed: the source shows it.
      if (x !== y) return [{ label: label.join(" › "), before: x!, after: y! }];
    }
    return [{ label: label.join(" › "), before: preview(field, before, titles), after: preview(field, after, titles) }];
  });
}

/* ---------------------------------------------------------------- The door for Swift */

const actions = { open, speak, look, know, choices, entries, matching, often, page, edit, keep, resume, close, form, missing, set, richText, markdoc, setRichText, newBlock, card, editPiece, piece, linkProblem, setLocation, addRow, copyRow, removeRow, putRow, moveRow, setFile, takeFile, putFile, setAlt, newPhotoPath, newFile, newLibraryFile, newLibraryPhoto, ownFolder, library, uses, usesOf, filesOf, save, review, versions, check, removal, order, reviewOrder, version };

/** Every action goes through here. All reads are immediate, so the answer is there when the engine has run its queue. */
(globalThis as unknown as { mica: unknown }).mica = (name: keyof typeof actions, args: string, done: (error: string | null, answer: string) => void) => {
  void (async () => (actions[name] as (...all: unknown[]) => unknown)(...(JSON.parse(args) as unknown[])))().then(
    (answer) => done(null, JSON.stringify(answer ?? null)),
    (error: unknown) => done(error instanceof Error ? error.message : String(error), ""),
  );
};
