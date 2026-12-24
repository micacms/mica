/**
 * Links and images inside rich text. A file of the media library has the path
 * that a media field has: `/media/house.jpg`. The server, the Astro loader and
 * `mica check` read the paths with these same rules.
 */

import { isMediaPath } from "./layout.js";
import type { RichTextFeature, RichTextToolbar } from "./types.js";

/** The features of each toolbar preset. */
export const RICH_TEXT_TOOLBARS: Record<Exclude<RichTextToolbar, RichTextFeature[]>, readonly RichTextFeature[]> = {
  minimal: ["bold", "italic", "link"],
  default: ["bold", "italic", "heading", "bulletList", "orderedList", "link"],
  full: ["bold", "italic", "strike", "heading", "bulletList", "orderedList", "blockquote", "link", "horizontalRule", "table", "image"],
};

/** The features that a field's `toolbar` gives: a preset's list, the list itself, or the default. */
export function richTextFeatures(toolbar: RichTextToolbar | undefined): readonly RichTextFeature[] {
  if (toolbar === undefined) return RICH_TEXT_TOOLBARS.default;
  return typeof toolbar === "string" ? RICH_TEXT_TOOLBARS[toolbar] : toolbar;
}

/** A target in one of its two forms: `<a target>`, or one without spaces, where brackets come in pairs. */
const TARGET = String.raw`(?:<([^<>\n]+)>|((?:[^\s()]|\([^\s()]*\))+))`;
/** `](target)`, and `[name]: target`: what comes before the target, and the target. */
const INLINE = new RegExp(String.raw`(\]\(\s*)${TARGET}`, "g");
const REFERENCE = /^(\s{0,3}\[[^\]]+\]:\s*)(?:<([^<>\n]+)>|(\S+))/gm;
/** A path of the library in quotes, wherever a tag has it: in an attribute, a list or an object. An escaped quote starts none. */
const QUOTED = /(?<!\\)"(\/media\/(?:[^"\\\n]|\\.)*)"/g;
const unquoted = (source: string): string => source.replace(/\\(.)/g, "$1");

/**
 * The targets that Markdoc names: `![alt](/media/x.jpg)`, `[Price list](/media/prices.pdf)`, a reference
 * `[x]: /media/x.jpg`, and a path in quotes, as in the tag `{% figure src="/media/x.jpg" %}`. `moveMarkdocTargets`
 * changes the same ones: a target that only one of the two finds is a file that Mica loses.
 */
export function markdocTargets(text: string): string[] {
  const written = [...text.matchAll(INLINE), ...text.matchAll(REFERENCE)].map((match) => (match[2] ?? match[3])!);
  return [...written, ...[...text.matchAll(QUOTED)].map((match) => unquoted(match[1]!))];
}

/** Markdoc without its code blocks and code spans, where `![…](…)` is text, not an image. */
function withoutCode(text: string): string {
  return text.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, "").replace(/`[^`\n]*`/g, "");
}

const IMAGE = new RegExp(String.raw`!\[((?:[^\]\\]|\\.)*)\]\(\s*${TARGET}`, "g");

/** The images in Markdoc, `![alt](/media/x.jpg)` or `![alt](</media/x y.jpg>)`, with their path as written and their alt text. Code is left out. */
export function markdocImages(text: string): Array<{ target: string; alt: string }> {
  return [...withoutCode(text).matchAll(IMAGE)].map((match) => ({ target: (match[2] ?? match[3])!, alt: match[1]!.replace(/\\([^\w\s])/g, "$1") }));
}

/** A path as Markdown reads it: a space, a bracket or a letter outside ASCII is percent-encoded. */
export function markdocAddress(path: string): string {
  return /[\s()<>]|[^\x00-\x7f]/.test(path) ? encodeURI(path).replace(/\(/g, "%28").replace(/\)/g, "%29") : path;
}

/**
 * Markdoc with the new paths of moved files: in links, in images, and in the quotes of a tag. Only these
 * characters of the source change, so a tag that Mica cannot write again is safe too.
 */
export function moveMarkdocTargets(text: string, moves: ReadonlyMap<string, string>): string {
  const moved = (target: string): string | undefined => {
    const path = resolveMarkdocTarget(target);
    return path === null ? undefined : moves.get(`/${path}`);
  };
  // `#page=2` and the like stay.
  const address = (to: string, target: string): string => `${markdocAddress(to)}${/[?#].*$/.exec(target)?.[0] ?? ""}`;
  const written = (all: string, start: string, angled: string | undefined, plain: string | undefined): string => {
    const target = (angled ?? plain)!;
    const to = moved(target);
    return to === undefined ? all : `${start}${address(to, target)}`;
  };
  const quoted = (all: string, source: string): string => {
    const target = unquoted(source);
    // A tag has a path as it is, or an address.
    const path = moves.get(target);
    if (path !== undefined) return JSON.stringify(path);
    const to = moved(target);
    return to === undefined ? all : JSON.stringify(address(to, target));
  };
  return text.replace(INLINE, written).replace(REFERENCE, written).replace(QUOTED, quoted);
}

const blank = (part: string): string => part.replace(/[^\n]/g, " ");

/**
 * The words of Markdoc, with a space for each character that is not one of them: marks, addresses, images, tags and
 * code. The length stays, so a position in the result is the same position in the source.
 */
export function markdocProse(source: string): string {
  return source
    .replace(/^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]*\1[ \t]*$|$(?![\s\S]))/gm, blank)
    .replace(/`[^`\n]*`/g, blank)
    .replace(/\{%[\s\S]*?%\}/g, blank)
    .replace(/!\[(?:[^\]\\]|\\.)*\]\([^)\n]*\)/g, blank)
    .replace(/^\s{0,3}\[[^\]\n]+\]:[^\n]*$/gm, blank)
    .replace(/\[((?:[^\]\\]|\\.)*)(\]\([^)\n]*\))/g, (_link, words: string, address: string) => ` ${words}${blank(address)}`)
    .replace(/^[ \t]*\|?[ \t]*:?-{3,}[-:| \t]*$/gm, blank)
    .replace(/^[ \t]*(?:(?:#{1,6}|[-*+]|\d+[.)]|>)[ \t]+)+/gm, blank)
    .replace(/\\(?=[^\w\s])/g, " ")
    .replace(/\*+|~~|\||(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, blank);
}

/** An address on the web, an address of another kind such as `mailto:`, or an anchor: not a file of the content. */
export function isWebAddress(target: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("//") || target.startsWith("#");
}

/** A rich-text target as the content path of a file in the media library, or null for any other target. */
export function resolveMarkdocTarget(target: string): string | null {
  if (!target.startsWith("/") || isWebAddress(target)) return null;
  let decoded = target.split(/[?#]/)[0]!;
  try {
    decoded = decodeURI(decoded);
  } catch {
    // A `%` that encodes nothing is part of the name.
  }
  return isMediaPath(decoded) ? decoded.slice(1) : null;
}
