/** A stored value as a person reads it. */
import {
  type AnyField, isLocalizedObject, isRecord, labelEntry, MEDIA_FILE_TYPES, type Referrer, type RichTextField, singleValue,
} from "@micacms/core/internal";

import { formatLocale } from "@/lib/language";
import { placeOf } from "@/lib/location";
import { type ProseMirrorNode, readMarkdoc, TEXT_BLOCK } from "@/lib/markdoc";

import { site } from "./site";

/** The titles of the entries that a relation can point to, by the collection and the ID. */
export type Titles = Map<string, Map<string, string>>;

/** The latitude and the longitude of a stored place. */
export function pointOf(value: unknown): [number, number] | undefined {
  const place = placeOf(value);
  return place ? [place.latitude, place.longitude] : undefined;
}

export const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === null || value === undefined ? [] : [value]);

/** A value as one short text, for a list or a comparison. */
/** One for each form, because a new one is slow. */
const dateFormats = new Map<string, Intl.DateTimeFormat>();

/** A stored date in words, as the editor shows it: a day has no time zone, and a time is the one of the phone. */
function dateText(value: string, withTime: boolean): string {
  const isDay = /^\d{4}-\d{2}-\d{2}$/.test(value), date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const key = `${formatLocale.value} ${isDay} ${withTime}`;
  if (!dateFormats.has(key)) dateFormats.set(key, new Intl.DateTimeFormat(formatLocale.value, { dateStyle: "medium", ...(isDay ? { timeZone: "UTC" } : withTime ? { timeStyle: "short" } : {}) }));
  return dateFormats.get(key)!.format(date);
}

export function preview(field: AnyField | undefined, stored: unknown, titles: Titles): string {
  if (!field) return "";
  const value = singleValue(field, stored);
  const kind = isLocalizedObject(field) && field.kind === "object" ? Object.values(field.fields)[0]! : field;
  if (kind.kind === "select") return list(value).map((one) => kind.options.find((option) => option.value === one)?.label ?? String(one)).join(", ");
  if (kind.kind === "relation") return list(value).map((one) => titles.get(kind.collection)?.get(String(one)) ?? String(one)).join(", ");
  if (kind.kind === "date") return typeof value === "string" ? dateText(value, kind.includeTime === true) : "";
  if (kind.kind === "number") return typeof value === "number" ? `${value}${kind.unit ? ` ${kind.unit}` : ""}` : "";
  if (kind.kind === "boolean") return value === true ? "✓" : "✗";
  if (kind.kind === "media") return list(value).filter(isRecord).map((file) => String(file["path"] ?? file["id"] ?? "").split("/").at(-1)! + (file["alt"] ? ` (${String(file["alt"])})` : "")).join(", ");
  if (kind.kind === "location") return pointOf(value)?.join(", ") ?? "";
  if (Array.isArray(value)) return value.filter((one) => typeof one === "string").join(", ");
  return typeof value === "string" ? value.trim() : "";
}

/** A formatted text as a person reads it, without the signs of Markdoc. A source with parts that the editor cannot show stays as it is. */
const plainTexts = new Map<string, string>();

export function plainText(field: RichTextField, source: string | undefined): string {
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

export function firstImage(data: unknown): string | undefined {
  for (const value of Array.isArray(data) ? data : isRecord(data) ? Object.values(data) : []) {
    if (isRecord(value) && typeof value["path"] === "string" && /\.(jpe?g|png|webp|avif|gif)$/i.test(value["path"])) return value["path"];
    if (Array.isArray(value) && isRecord(value[0]) && "path" in value[0]) return firstImage(value);
  }
  return undefined;
}

/** A document in words: "Person: Anna". */
export const nameOf = (one: Referrer) => (one.kind === "entry" ? labelEntry(site.collections[one.collection]!, one.id, one.title) : one.title);

export const isImage = new RegExp(`\\.(?:${MEDIA_FILE_TYPES.image.extensions.join("|")})$`, "i");
