/**
 * What a rich text can have that the editor cannot show. The editor opens such a text read-only, because a save would
 * lose that part. `mica check` names it before an editor finds it.
 */

import Markdoc, { type Node as MarkdocNode } from "@markdoc/markdoc";

import { readTextBlocks, type TextBlock } from "./text-blocks.js";
import type { RichTextField } from "./types.js";

/** Each part in words that follow "This text contains". `{name}` and `{type}` take a value. */
export const READ_ONLY_TEXT_PARTS = [
  "a comment",
  'a "{type}" node',
  "a {% {name} %} tag",
  "a {% {name} %} tag with something that its form has no field for",
  "front matter",
  "a variable such as {% $name %}",
  "a link title with a tag or a line break",
  "a table with aligned columns",
  "a table row with more cells than the header",
  "an image title with a tag or a line break",
  "an image inside a line of text",
  "an image in a list",
  "a block inside a table",
  "an attribute such as {% .class %}",
  "Markdoc that does not parse",
] as const;

export interface ReadOnlyPart {
  text: (typeof READ_ONLY_TEXT_PARTS)[number];
  values: Record<string, string>;
  /** The line of the first one, from 1. */
  line: number;
}

/** The Markdoc node types that the editor can show and write back unchanged. */
const SUPPORTED = new Set([
  "document", "paragraph", "inline", "text", "softbreak", "hardbreak", "strong", "em", "s", "code",
  "link", "heading", "blockquote", "hr", "fence", "list", "item",
  "table", "thead", "tbody", "tr", "th", "td", "image",
]);

/** The image of a paragraph that holds nothing else, which the editor shows as an image block. */
export function loneImage(inlines: MarkdocNode[]): MarkdocNode | undefined {
  const meaningful = inlines.filter((node) => !(node.type === "text" && String(node.attributes["content"] ?? "").trim() === ""));
  return meaningful.length === 1 && meaningful[0]!.type === "image" ? meaningful[0] : undefined;
}

/** Whether a body row of a table has more cells than its header: Markdown drops them, and a save would lose them. */
function widerRows(source: string, table: MarkdocNode): boolean {
  const [first, last] = [table.lines[0], table.lines.at(-1)];
  if (first === undefined || last === undefined) return false;
  const cells = (line: string) =>
    line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).length;
  const rows = source.split("\n").slice(first, last).filter((line) => line.trim() !== "");
  const header = rows[0] === undefined ? 0 : cells(rows[0]);
  return rows.slice(2).some((row) => cells(row) > header);
}

/** A title that the editor cannot write back in quotes. */
const hardTitle = (node: MarkdocNode): boolean => node.attributes["title"] != null && /\n|\{%/.test(String(node.attributes["title"]));

/** Null for a text that Markdoc refuses, such as one with thousands of lists in each other. */
function parsed(source: string): MarkdocNode | null {
  try {
    return Markdoc.parse(source);
  } catch {
    return null;
  }
}

/** The parts of a text that the editor cannot show, each once. Empty when an editor can change the text. */
export function readOnlyTextParts(
  field: RichTextField,
  source: string,
  document: MarkdocNode | null = parsed(source),
  blocks: readonly TextBlock[] = readTextBlocks(field, source).blocks,
): ReadOnlyPart[] {
  if (!document) return [{ text: "Markdoc that does not parse", values: {}, line: 1 }];
  const found = new Map<string, ReadOnlyPart>();
  const add = (line: number | undefined, text: ReadOnlyPart["text"], values: Record<string, string> = {}): void => {
    const key = JSON.stringify([text, values]);
    if (!found.has(key)) found.set(key, { text, values, line: (line ?? 0) + 1 });
  };
  const names = new Set(blocks.map((block) => block.name));
  for (const { name, lossy, start } of blocks) {
    if (lossy) add(source.slice(0, start).split("\n").length - 1, "a {% {name} %} tag with something that its form has no field for", { name });
  }

  // `ancestors` is the path from the document down to the parent of `node`.
  const visit = (node: MarkdocNode, ancestors: MarkdocNode[]): void => {
    const parent = ancestors.at(-1);
    // A part of a line has no line of its own.
    const line = [node, ...ancestors.toReversed()].find((one) => one.lines.length > 0)?.lines[0];
    // A block of the site: its own form shows the text in it.
    if (node.type === "tag" && ancestors.length === 1 && names.has(node.tag ?? "")) return;
    if (node.type === "document" && node.attributes["frontmatter"]) add(0, "front matter");
    // A variable or a function, such as `{% $name %}`, is a text node without a string.
    if (node.type === "text" && typeof node.attributes["content"] !== "string") add(line, "a variable such as {% $name %}");
    if (node.type === "tag") add(line, "a {% {name} %} tag", { name: node.tag ?? "" });
    else if (node.type === "comment") add(line, "a comment");
    else if (!SUPPORTED.has(node.type)) add(line, 'a "{type}" node', { type: node.type });
    else if (node.type === "link" && hardTitle(node)) add(line, "a link title with a tag or a line break");
    else if ((node.type === "th" || node.type === "td") && node.attributes["align"]) add(line, "a table with aligned columns");
    else if (node.type === "table" && widerRows(source, node)) add(line, "a table row with more cells than the header");
    else if (node.type === "image") {
      const paragraph = ancestors.at(-2);
      const alone = parent?.type === "inline" && paragraph?.type === "paragraph" && loneImage(parent.children) === node;
      if (hardTitle(node)) add(line, "an image title with a tag or a line break");
      else if (!alone || ancestors.some((ancestor) => ancestor.type === "table")) add(line, "an image inside a line of text");
      else if (ancestors.some((ancestor) => ancestor.type === "item")) add(line, "an image in a list");
    } else if (["list", "fence", "table", "blockquote"].includes(node.type) && ancestors.some((ancestor) => ancestor.type === "table")) {
      add(line, "a block inside a table");
    }
    // The attributes of a tag are part of the tag, which has its own words above.
    if (node.type !== "tag" && node.annotations.length > 0) add(line, "an attribute such as {% .class %}");
    if (node.errors.length > 0) add(line, "Markdoc that does not parse");
    for (const child of node.children) visit(child, [...ancestors, node]);
  };

  visit(document, []);
  return [...found.values()];
}
