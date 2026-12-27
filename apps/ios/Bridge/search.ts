/** The words of the whole website, for the search. The model says which fields have words that people read. */
import {
  type Collection, compareEntries, entryTitle, type FieldMap, hasRows, humanise, isLocalizedObject, isRecord, rowFields, type Singleton,
} from "@micacms/core/internal";

import { readable } from "./files";
import { readStored } from "./form";
import { choices } from "./lists";
import { type Data, site, targetsOf } from "./site";
import { firstImage, list } from "./words";

/** The label of a field with its words. */
type Piece = [label: string, text: string];

/** The words of a document, and the entries that its fields link to, by the label of the field. */
interface Words { pieces: Piece[]; links: Map<string, string[]> }

/** What the last answer had, so that the next one has only what changed. */
const sent = new Map<string, Data>();

/**
 * `all` has each document of the website in the order of its list, and `fresh` those that changed since the last question.
 * `others` has the titles of linked entries that are not in the website's content.
 */
export async function texts() {
  const all: string[] = [], fresh: unknown[] = [];
  const add = (def: Collection | Singleton, id: string | null, title: string, data: Data) => {
    const key = `${def.name}/${id ?? ""}`;
    all.push(key);
    if (sent.get(key) === data) return;
    sent.set(key, data);
    const { pieces, links } = wordsIn(def.fields, data);
    fresh.push({ key, part: def.name, entry: id, title, image: firstImage(data), pieces, links: [...links].map(([label, to]) => ({ label, to })) });
  };
  for (const def of Object.values(site.collections)) {
    for (const { id, data } of (await readable(def)).entries.sort(compareEntries(def))) add(def, id, entryTitle(def, data), data);
  }
  for (const def of Object.values(site.singletons)) {
    // One that Mica cannot read has no words. Its form says what is wrong.
    const data = await readStored(def.name, null).catch(() => null);
    if (data) add(def, null, def.label, data);
  }
  const now = new Set(all);
  for (const key of sent.keys()) if (!now.has(key)) sent.delete(key);
  const others: Record<string, string> = {}, targets = new Set<string>();
  for (const def of [...Object.values(site.collections), ...Object.values(site.singletons)]) targetsOf(def.fields, targets);
  for (const name of targets) if (!site.collections[name]) for (const { value, label } of await choices(name)) others[`${name}/${value}`] = label;
  return { all, fresh, others };
}

function wordsIn(fields: FieldMap, data: Data, translated?: string, found: Words = { pieces: [], links: new Map() }): Words {
  for (const [key, field] of Object.entries(fields)) {
    if (field.hidden) continue;
    const value = data[key], label = translated ? `${translated} (${key.toUpperCase()})` : field.label ?? humanise(key);
    const add = (text: string) => { if (text.trim()) found.pieces.push([label, text]); };
    if (field.kind === "object") {
      if (isRecord(value)) wordsIn(field.fields, value, isLocalizedObject(field) ? label : undefined, found);
    } else if (hasRows(field)) {
      for (const row of list(value)) {
        const inside = rowFields(field, row);
        if (inside && isRecord(row)) wordsIn(inside, row, undefined, found);
      }
    } else if (field.kind === "richText") {
      if (typeof value === "string") add(wordsOf(value));
    } else if (field.kind === "select") {
      add(list(value).map((one) => field.options.find((option) => option.value === one)?.label ?? String(one)).join(", "));
    } else if (field.kind === "relation") {
      const to = list(value).filter((one) => typeof one === "string" && one).map((one) => `${field.collection}/${String(one)}`);
      if (to.length) found.links.set(label, [...(found.links.get(label) ?? []), ...to]);
    } else if (field.kind === "tags") {
      add(list(value).join(", "));
    } else if (field.kind === "media") {
      add(list(value).map((file) => (isRecord(file) && file["alt"] ? String(file["alt"]) : "")).filter(Boolean).join(", "));
    } else if (["text", "textarea", "email", "url", "id"].includes(field.kind)) {
      if (typeof value === "string") add(value);
    }
  }
  return found;
}

/** The words of a formatted text. To read it with Markdoc takes too long for a whole website. */
const wordsOf = (source: string) => source
  // Of a block and of an image with settings, only what is a text and no path.
  .replace(/\{%([\s\S]*?)%\}/g, (_, inside: string) => [...inside.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((one) => one[1]!).filter((one) => !one.startsWith("/")).join(" "))
  .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
  .replace(/^[ \t]*(?:#{1,6}|>|[-*+]|\d+\.)[ \t]+/gm, "")
  // The lines and the walls of a table
  .replace(/^[|:\- \t]{3,}$/gm, "").replaceAll("|", " ")
  .replace(/\*\*|~~|`|\\(?=[^\w\s])/g, "")
  .replace(/(^|[\s(])[*_]|[*_](?=[\s).,;:!?]|$)/gm, "$1")
  .replace(/\s+/g, " ");
