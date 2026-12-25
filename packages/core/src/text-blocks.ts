/**
 * Blocks in rich text (docs/adr/0053-blocks-in-rich-text.md). In the file, a block is a Markdoc tag between the
 * paragraphs: its attributes are the values of the block's fields, and the text between its tags is the value of the
 * block's rich-text field. A media value has its path as in `index.json`: `/media/…`.
 */

import Markdoc, { type Node as MarkdocNode } from "@markdoc/markdoc";

import { projectFields } from "./serialize.js";
import type { FieldMap, RichTextField } from "./types.js";
import { isRecord } from "./walk.js";

/** One permitted block of a rich text. */
export interface TextBlock {
  name: string;
  fields: FieldMap;
  /** The values as the tag has them: a field without a value is not in it. */
  values: Record<string, unknown>;
  /** The tag as written, and its place in the text: from `start` to before `end`. */
  source: string;
  start: number;
  end: number;
  /** The tag holds something that the values do not have, such as a variable: written again, it would lose it. */
  lossy: boolean;
}

/** The key of the field whose value is between the tags. `defineSite` permits one in a block of a rich text. */
export const bodyField = (fields: FieldMap): string | undefined => Object.keys(fields).find((key) => fields[key]!.kind === "richText");

/** The source of a tag between paragraphs. */
export interface TagSource {
  start: number;
  end: number;
  source: string;
  /** The text between the tags; null for a tag that closes itself. */
  body: string | null;
}

/** Gives the source of the tags of `text`, which Markdoc parsed: Markdoc knows the lines of a tag. */
export function tagSources(text: string): (tag: MarkdocNode) => TagSource {
  // The line ends that Markdoc knows, also one CR.
  const lines = [...text.matchAll(/([^\r\n]*)(\r\n?|\n|$)/g)].map(({ index, 1: line }) => ({ line: line!, start: index, end: index + line!.length }));
  return ({ lines: at }) => {
    // The first and the last line of the opening tag, then of the closing tag. Each last line is not part of the tag.
    const [{ start }, { end }] = [lines[at[0]!]!, lines[at.at(-1)! - 1]!];
    const body = at.length < 4 ? null : lines.slice(at[1], at[2]).map(({ line }) => line).join("\n");
    return { start, end, source: text.slice(start, end), body: body && trimBody(body) };
  };
}

/** The text between two tags. The indentation of its first line stays: in a list it has a meaning. */
const trimBody = (body: string): string => body.trimEnd().replace(/^(?:[^\S\n]*\n)+/, "");

/**
 * The permitted blocks of a rich text in their order, and what is wrong with its tags, each as a sentence. A tag that
 * is not a permitted block is no problem: the website can have tags of its own.
 */
export function readTextBlocks(field: RichTextField, text: string): { blocks: TextBlock[]; problems: string[] } {
  const definitions = field.definitions ?? {};
  const blocks: TextBlock[] = [];
  const problems: string[] = [];
  if (Object.keys(definitions).length === 0 || !text.includes("{%")) return { blocks, problems };

  let document: MarkdocNode;
  try {
    document = Markdoc.parse(text);
  } catch (error) {
    // Such as a value with thousands of lists in each other.
    return { blocks, problems: [`Mica cannot read the tags in this text: ${error instanceof Error ? error.message : String(error)}`] };
  }
  const sourceOf = tagSources(text);
  for (const node of document.children) {
    if (!isTag(node) || !Object.hasOwn(definitions, node.tag!)) continue;
    const { fields } = definitions[node.tag!]!;
    const { body, ...place } = sourceOf(node);
    const values: Record<string, unknown> = { ...node.attributes };
    const key = bodyField(fields);
    const before = problems.length;
    if (!isPlain(values)) problems.push(`The block "${node.tag}" has a variable or a function. Mica reads only plain values.`);
    if (key !== undefined && Object.hasOwn(values, key)) problems.push(`The block "${node.tag}" has "${key}" as an attribute. Put this text between the tags.`);
    else if (key !== undefined && body) values[key] = body;
    else if (body) problems.push(`The block "${node.tag}" has text between its tags, but no field for it.`);
    blocks.push({ name: node.tag!, fields, values, ...place, lossy: problems.length > before || node.errors.length > 0 });
  }

  const visit = (node: MarkdocNode, top: boolean): void => {
    for (const error of node.errors) problems.push(`Line ${error.location?.start?.line === undefined ? (node.lines[0] ?? 0) + 1 : error.location.start.line + 1} has a tag that Mica cannot read: ${error.message}`);
    if (isTag(node) && !top && Object.hasOwn(definitions, node.tag!)) {
      problems.push(`The block "${node.tag}" must be on lines of its own between the paragraphs, not in a line of text, a list, a quote, a table or another tag.`);
    }
    // A tag in a code block is code.
    if (node.type !== "fence") for (const child of node.children) visit(child, false);
  };
  for (const node of document.children) visit(node, true);
  return { blocks, problems };
}

/** The names of the tags in a rich text that are not a permitted block: the website shows them only if it declares them. */
export function otherTags(field: RichTextField, text: string): string[] {
  if (!text.includes("{%")) return [];
  let document: MarkdocNode;
  try {
    document = Markdoc.parse(text);
  } catch {
    // `readTextBlocks` says what is wrong.
    return [];
  }
  // A tag in a code block is code.
  const tagsIn = (node: MarkdocNode): string[] => (node.type === "fence" ? [] : [...(isTag(node) ? [node.tag!] : []), ...node.children.flatMap(tagsIn)]);
  const names = tagsIn(document);
  return [...new Set(names)].filter((name) => !Object.hasOwn(field.definitions ?? {}, name) && !Object.hasOwn(Markdoc.tags, name));
}

/** Whether a value has no Markdoc variable and no function, also in a list or an object. */
const isPlain = (value: unknown): boolean =>
  typeof value !== "object" || value === null || (!Markdoc.Ast.isAst(value) && Object.values(value).every(isPlain));

const isTag = (node: MarkdocNode): boolean => node.type === "tag" && node.tag !== undefined;

/** The text with spaces in the place of each permitted block. The length stays, so a position stays the same. */
export function withoutTextBlocks(text: string, blocks: readonly TextBlock[]): string {
  return replaceBlocks(text, blocks, ({ source }) => source.replace(/[^\r\n]/g, " "));
}

/**
 * The text with each permitted block that `map` gives new values written again, with the line ends of the text. The
 * rest of the text stays as it is, and so does a block that would lose something.
 */
export function mapTextBlocks(field: RichTextField, text: string, map: (block: TextBlock) => Record<string, unknown> | null): string {
  const lineEnd = text.includes("\r\n") ? "\r\n" : "\n";
  return replaceBlocks(text, readTextBlocks(field, text).blocks, (block) => {
    const values = block.lossy ? null : map(block);
    return values ? writeTextBlock(block.name, block.fields, values).replaceAll("\n", lineEnd) : block.source;
  });
}

function replaceBlocks(text: string, blocks: readonly TextBlock[], replace: (block: TextBlock) => string): string {
  let result = "";
  let from = 0;
  for (const block of blocks) {
    result += text.slice(from, block.start) + replace(block);
    from = block.end;
  }
  return result + text.slice(from);
}

/**
 * A block as a tag: the values in model order, then the ones that the model does not declare. An empty value is left
 * out. One value is on the line of the name; with more, each has a line of its own, so that a diff shows what changed.
 */
export function writeTextBlock(name: string, fields: FieldMap, values: Record<string, unknown>): string {
  const attributes = Object.entries(withoutEmpty(fields, projectFields(fields, values, {}, values))).map(([key, value]) => `${key}=${writeValue(value)}`);
  const text = values[bodyField(fields) ?? ""];
  const body = typeof text === "string" ? trimBody(text) : "";
  const open = [`{% ${name}`, ...attributes].join(attributes.length > 1 ? "\n   " : " ");
  return body ? `${open} %}\n${body}\n{% /${name} %}` : `${open} /%}`;
}

/** The values without the empty ones, also in objects and rows. A reader gives a missing value its empty value. */
function withoutEmpty(fields: FieldMap, values: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    const field = fields[key];
    if (!field) {
      result[key] = value;
      continue;
    }
    let next = value;
    if (field.kind === "object" && isRecord(value)) next = withoutEmpty(field.fields, value);
    if (field.kind === "repeater" && Array.isArray(value)) next = value.map((row) => (isRecord(row) ? withoutEmpty(field.fields, row) : row));
    const empty = next == null || next === "" || next === false || (Array.isArray(next) && next.length === 0) || (isRecord(next) && Object.keys(next).length === 0);
    if (!empty) result[key] = next;
  }
  return result;
}

/** Characters that Markdoc has no escape for, and no text needs: control characters, and halves of a pair. */
// eslint-disable-next-line no-control-regex
const NOT_TEXT = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]|\p{Surrogate}/gu;

/** A value as Markdoc writes it: as JSON, with plain keys, and a space after each comma. */
function writeValue(value: unknown): string {
  if (typeof value === "string") return JSON.stringify(value.replace(NOT_TEXT, ""));
  // Markdoc does not read `1e-7`.
  if (typeof value === "number" && String(value).includes("e")) return value.toLocaleString("en-US", { useGrouping: false, maximumFractionDigits: 20 });
  if (Array.isArray(value)) return `[${value.map(writeValue).join(", ")}]`;
  if (isRecord(value)) {
    const entries = Object.entries(value).filter(([, one]) => one !== undefined);
    return `{${entries.map(([key, one]) => `${/^[a-zA-Z][\w-]*$/.test(key) ? key : writeValue(key)}: ${writeValue(one)}`).join(", ")}}`;
  }
  return JSON.stringify(value ?? null);
}
