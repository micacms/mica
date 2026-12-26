/** Advice of plugins about a saved text: finding its words again after an edit, and what the editor chose to ignore. */

import type { Advice } from "@/api";
import { plural } from "@/lib/language";
import { store, stored } from "@/lib/local-storage";

/** Where occurrence `occurrence` of `quote` starts in `text`, or -1: the words are gone. */
export function placeOf(text: string, quote: { text: string; occurrence: number }): number {
  let at = text.indexOf(quote.text);
  for (let skipped = 0; at !== -1 && skipped < quote.occurrence; skipped++) at = text.indexOf(quote.text, at + 1);
  return at;
}

/** The advice without the words that an edit took out of `text`. */
export function stillIn(text: string, items: readonly Advice[]): Advice[] {
  return items.filter((item) => !item.quote || placeOf(text, item.quote) !== -1);
}

/** Where the words of each advice are in `text`, in the order of the text. */
export function placesOf(text: string, items: readonly Advice[]): { item: Advice; start: number; end: number }[] {
  return items
    .flatMap((item) => {
      const start = item.quote ? placeOf(text, item.quote) : -1;
      return item.quote && start !== -1 ? [{ item, start, end: start + item.quote.text.length }] : [];
    })
    .sort((a, b) => a.start - b.start);
}

/** `text` in parts: the words of each advice, and what is between them. Words inside other words have no part of their own. */
export function partsOf(text: string, items: readonly Advice[]): { text: string; item: Advice | null }[] {
  const parts: { text: string; item: Advice | null }[] = [];
  let done = 0;
  for (const { item, start, end } of placesOf(text, items)) {
    if (start < done) continue;
    if (start > done) parts.push({ text: text.slice(done, start), item: null });
    parts.push({ text: text.slice(start, end), item });
    done = end;
  }
  if (done < text.length) parts.push({ text: text.slice(done), item: null });
  return parts;
}

/** Names one piece of advice in a form: the same in each answer of the plugin, and on the element of its underlined words (`data-advice`). */
export function adviceId({ plugin, path, message, quote }: Advice): string {
  return JSON.stringify([plugin, path, message, quote?.text, quote?.occurrence]);
}

/** Names one piece of advice in a document. The occurrence is not in it: "Ignore" is for each place of the words in the field. */
export function adviceKey(document: string, advice: Advice): string {
  return JSON.stringify([document, advice.plugin, advice.path, advice.quote?.text ?? null, advice.message]);
}

const STORAGE_KEY = "mica:ignored-advice";
/** The oldest go first: the list never fills the browser's storage. */
const MAX_IGNORED = 500;

/** The keys that the editor ignores in this browser. */
export function ignoredAdvice(): string[] {
  try {
    const value: unknown = JSON.parse(stored(STORAGE_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((key): key is string => typeof key === "string") : [];
  } catch {
    return [];
  }
}

export function ignoreAdvice(key: string): string[] {
  const next = [...ignoredAdvice().filter((other) => other !== key), key].slice(-MAX_IGNORED);
  store(STORAGE_KEY, JSON.stringify(next));
  return next;
}

/** "1 thing to check", "3 things to check". */
export function toCheck(count: number): string {
  return plural(count, "{count} thing to check", "{count} things to check");
}
