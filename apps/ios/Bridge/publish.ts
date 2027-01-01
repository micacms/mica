/** From the open document to its files, and what Publish shows and refuses. */
import {
  analyseChanges, type AnyField, type BlocksField, canonicalJson, type Collection, collectionIds, compareDocuments, type ContentChange, type ContentSource,
  declaresDocument, type DocumentChange, documentLinks, documentPath, entryDataPath, entryFiles, entryFolder, entryTitle, type FieldMap, firstFree, humanise, isRecord, type NameOfRow,
  ORDER_FILE, ownerOfPath, readCollectionEntry, readOrder, readSingleton, type Referrer, type RepeaterField, resolveIdField, rowFields, scanSite, serializeEntry, type Singleton,
  validateFields, wantedId, withEmptyValues,
} from "@micacms/core/internal";

import { inLanguage, t } from "@/lib/language";

import { readable, source } from "./files";
import { drafts, readStored, rowOf } from "./form";
import { uses } from "./library";
import { titlesFor } from "./lists";
import { type Data, definition, lockOf, site } from "./site";
import { list, nameOf, plainText, preview, type Titles } from "./words";

/**
 * The files to write for a draft, by the rules of a draft: a required value can be missing. A wrong value gives no
 * files; the form then shows the problem. A document that says the same as before gives no files either, and one that
 * says the same as `published` gets those texts back: a file that a person wrote can have another order of the keys.
 */
export async function save(number: number, published: Record<string, string> = {}) {
  const draft = drafts.get(number)!;
  const def = definition(draft.name);
  if (lockOf(draft.name)) throw new Error("This part is read-only.");
  const result = validateFields<Data>(draft.fields, draft.data, { enforceRequired: false });
  draft.issues = result.ok ? [] : result.issues;
  if (!result.ok) return { ok: false, id: draft.id, files: {}, remove: [] };

  if (def.type === "collection" && draft.id === null) {
    const wanted = wantedId(def, result.data);
    // Without a title there is nothing to save yet.
    if (!wanted) return { ok: true, id: null, files: {}, remove: [] };
    // As the Mica server: a folder without a document, such as one that Git left behind, does not take the ID.
    const taken = new Set((await collectionIds(source, draft.name)).filter((one) => native.exists(entryDataPath(draft.name, one)))), key = resolveIdField(def);
    const id = await firstFree((suffix) => `${wanted}${suffix}`, (one) => taken.has(one));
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
export async function review(name: string, id: string | null, before: Record<string, string>) {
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
    changes: then === null ? [] : compare(def.fields, then, now, await titlesFor(def.fields)),
  };
}

/** Two versions of a document that two people changed: `before` of each change is theirs, and `after` is mine. */
export async function versions(name: string, id: string | null, theirs: Record<string, string>, mine: Record<string, string>) {
  const def = definition(name);
  const read = (texts: Record<string, string>) => id === null ? readSingleton(publishedSource(texts), def as Singleton, name) : readCollectionEntry(publishedSource(texts), def as Collection, name, id);
  const [a, b] = [await read(theirs), await read(mine)];
  const one = b ?? a;
  return { title: one && def.type === "collection" ? entryTitle(def, one) : (id ?? def.label), isNew: false, isRemoved: !b, changes: a && b ? compare(def.fields, a, b, await titlesFor(def.fields)) : [] };
}

/**
 * What Publish refuses, by the rules of the Mica editor: the messages of each document with the path of the row that they are in, such as `team/anna`, `home/` or
 * `team/_order.json`, and of each other file by its path.
 */
export async function check(changes: ContentChange[]) {
  const found: Record<string, Array<{ text: string; place?: string | undefined }>> = {};
  for (const { path, issues } of (await analyseChanges(site, source, changes)).validation.problems) {
    const owner = ownerOfPath(site, path);
    const key = owner.kind === "entry" ? `${owner.collection}/${owner.id}` : owner.kind === "singleton" ? `${owner.name}/` : owner.kind === "order" ? `${owner.collection}/${ORDER_FILE}` : path;
    const name = owner.kind === "entry" ? owner.collection : owner.kind === "singleton" ? owner.name : undefined;
    // A file that nobody can read has no rows.
    const data = name && issues.some((one) => /\.\d+(\.|$)/.test(one.path)) ? await readStored(name, owner.kind === "entry" ? owner.id : null).catch(() => null) : null;
    const fields = name && data ? definition(name).fields : {}, titles = await titlesFor(fields);
    for (const one of issues) {
      const { names, place } = around(fields, data ?? {}, one.path, titles), text = inLanguage(one.message);
      (found[key] ??= []).push({ text: names ? `${names}: ${text}` : text, place });
    }
  }
  return found;
}

/** What a removal of an entry touches: who links to it, and the files of the library that only it uses. */
export async function removal(name: string, id: string) {
  const isIt = (one: Referrer) => one.kind === "entry" && one.collection === name && one.id === id;
  const referrers: string[] = [];
  await scanSite(site, source, ({ referrer, def, data }) => {
    if (!isIt(referrer) && documentLinks(def.fields, data).some((link) => link.kind === "relation" && link.collection === name && link.id === id)) referrers.push(nameOf(referrer));
  }, { unreadable: () => {} });
  const { isKnown, files } = await uses();
  return { referrers, folder: entryFolder(name, id), files: isKnown ? Object.keys(files).filter((path) => files[path]!.by.every((one) => one.part === name && one.id === id) && native.exists(path.slice(1))).map((path) => path.slice(1)) : [] };
}

/** The order of a collection as a change: its titles before and now. */
export async function reviewOrder(name: string, before: string | null, after?: string | null) {
  const def = site.collections[name]!;
  const { entries } = await readable(def);
  const titles = new Map(entries.map((entry) => [entry.id, entryTitle(def, entry.data)]));
  const names = (ids: unknown[] | null) => (ids ?? [...titles.keys()].sort()).map((id) => titles.get(String(id)) ?? String(id)).join(", ");
  const as = (text: string | null) => readOrder({ ...source, read: async () => text }, name).catch(() => null);
  const [then, now] = [await as(before), after === undefined ? await readOrder(source, name) : await as(after)];
  return { title: def.label, isNew: false, isRemoved: false, changes: [{ label: t("Order"), before: names(then), after: names(now) }] };
}

/** The changes between two versions of a document, in words. */
function compare(fields: FieldMap, a: Data, b: Data, titles: Titles) {
  const nameOf: NameOfRow = (field, row, index) => rowOf(field, row, index, "", titles, [], true).title;
  const wordsOf = ({ kind, label, field, before, after }: DocumentChange) => {
    const words = (value: unknown) => {
      if (kind === "value") return value === null || value === undefined ? "" : preview(field, value, titles);
      if (kind === "item") return canonicalJson(value);
      return list(value).map((row, index) => nameOf(field as BlocksField, isRecord(row) ? row : {}, index)).join(", ");
    };
    const change = { label: (kind === "order" ? [...label, t("Order")] : label).join(" › "), before: words(before), after: words(after) };
    if (field.kind !== "richText") return change;
    const [x, y] = [before, after].map((text) => plainText(field, typeof text === "string" ? text : undefined));
    // The same words: only the format changed, and the source shows it.
    return x === y ? change : { ...change, before: x!, after: y! };
  };

  const all = compareDocuments(fields, a, b, nameOf), found: Array<{ label: string; before: string; after: string; only?: string; list?: string }> = [];
  for (let index = 0; index < all.length;) {
    const row = rowAt(fields, all[index]!.path);
    const group = row ? all.slice(index).filter((one) => one.path.startsWith(`${row.path}.`)) : [all[index]!];
    index += group.length;
    const side = group.every((one) => one.before === undefined) ? "after" : group.every((one) => one.after === undefined) ? "before" : undefined;
    // A switch that is off in a new row is no news.
    const told = side ? group.filter((one) => !isNothing(one[side]) && !(row && one[side] === false)) : group;
    const whole = row && side && valueAt(side === "after" ? b : a, row.path);
    if (!isRecord(whole) || told.length > 1 || compareDocuments(row!.field.fields, {}, whole, nameOf).length !== group.length) {
      found.push(...told.map(wordsOf));
      continue;
    }
    // A new or a removed row with one value: that value says it all, and rows after each other are one change.
    const at = row!.path.split("."), label = group[0]!.label.slice(0, at.length - 1), last = found.at(-1);
    const change = { label: label.join(" › "), before: "", after: "", only: side!, list: `${side} ${at.slice(0, -1).join(".")}` };
    change[side!] = told[0] ? wordsOf(told[0])[side!] : `${Number(at.at(-1)) + 1} (${t("empty")})`;
    if (last?.list === change.list) last[side!] += `, ${change[side!]}`;
    else found.push(change);
  }
  return found.map(({ label, before, after, only }) => ({ label, before, after, only }));
}

const isNothing = (value: unknown) => value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0);

const valueAt = (data: unknown, path: string) =>
  path.split(".").reduce<unknown>((value, key) => (Array.isArray(value) ? value[Number(key)] : isRecord(value) ? value[key] : undefined), data);

/** The outermost row of a list that a path goes through. */
function rowAt(fields: FieldMap, path: string): { field: RepeaterField; path: string } | undefined {
  const keys = path.split(".");
  let inside = fields;
  for (const [index, key] of keys.entries()) {
    const field = inside[key];
    if (field?.kind === "repeater" && keys.length > index + 2) return { field, path: keys.slice(0, index + 2).join(".") };
    if (field?.kind !== "object") return undefined;
    inside = field.fields;
  }
  return undefined;
}

/** The rows and the blocks around a field, such as "Services › 4", and the path of the innermost one, whose screen has the field. */
function around(fields: FieldMap, data: Data, path: string, titles: Titles) {
  const keys = path.split("."), names: string[] = [];
  let inside: FieldMap | null = fields, value: unknown = data, place: string | undefined;
  for (let index = 0; index < keys.length - 1; index++) {
    const field: AnyField | undefined = inside?.[keys[index]!];
    value = isRecord(value) ? value[keys[index]!] : undefined;
    if (field?.kind === "object") inside = field.fields;
    else if (field?.kind === "repeater" || field?.kind === "blocks") {
      const at = Number(keys[++index]), row: unknown = list(value)[at];
      if (!isRecord(row)) break;
      names.push(field.label ?? humanise(keys[index - 1]!), rowOf(field, row, at, "", titles, [], true).title);
      place = keys.slice(0, index + 1).join(".");
      inside = rowFields(field, row);
      value = row;
    } else break;
  }
  return { names: names.join(" › "), place };
}
