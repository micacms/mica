import type { ParseAstro } from "../preview/templates.js";

const ISLAND = "server:defer";

/** A template without `server:defer`: the preview makes these parts with the page, because it has no server that makes them later. */
export function withoutIslands(source: string, parse: ParseAstro): string {
  if (!source.includes(ISLAND)) return source;
  const found: Array<[from: number, to: number]> = [];
  const walk = (node: unknown): void => {
    if (typeof node !== "object" || node === null) return;
    const { type, start, end } = node as { type?: string; start: number; end: number };
    if (type === "JSXAttribute" && /^server:defer(?![\w-])/.test(source.slice(start, end))) found.push([start, end]);
    else for (const inner of Object.values(node)) walk(inner);
  };
  walk(parse(source).ast);
  // From the end, so that each position stays right.
  return found.sort(([a], [b]) => b - a).reduce((text, [from, to]) => text.slice(0, from) + text.slice(to), source);
}
