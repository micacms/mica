/**
 * The advice of the plugins about a saved document, such as a word that a spell
 * check does not know. Advice is not a validation issue: it never stops a save
 * or Publish. A plugin that fails or takes too long gives none, and the others
 * go on. The time limit cannot stop a plugin that never gives the thread back
 * (decision record 47: a plugin runs in Mica's process).
 */

import { documentTexts, isRecord, type FieldMap, type Plugin, type PluginIssue, type PluginIssuesHook, type PluginIssuesRequest, type PluginText } from "@micacms/core/internal";

import type { Logger } from "../lib/logger.js";
import type { LoadedPlugins } from "../plugins.js";

/** One piece of advice, as the editor shows it. */
export interface Advice {
  /** The name of the plugin that gives it. */
  plugin: string;
  /** The dotted path of the field. */
  path: string;
  message: string;
  suggestions: string[];
  /**
   * The words that it is about, and which occurrence of them in the text it is, from 0. The editor finds them again
   * with this after the text changed. Null: the whole text.
   */
  quote: { text: string; occurrence: number } | null;
  /** An entry that the editor can add with one button, or null. */
  add: { label: string; collection: string; data: Record<string, unknown> } | null;
}

export interface DocumentAdvice {
  items: Advice[];
  /** The names of the plugins that gave no answer. The log has the reason. */
  failed: string[];
}

export interface AdviceDeps {
  plugins: LoadedPlugins;
  /** The model's plugins, for their options. */
  named: readonly Plugin[];
  /** The entries of a collection, drafts included. */
  entries: (collection: string) => Promise<Array<{ id: string; data: Record<string, unknown> }>>;
  logger: Logger;
  timeoutMs?: number;
}

const TIMEOUT_MS = 10_000;
/** More than an editor reads: a text in a language that the plugin does not know. */
const MAX_ITEMS = 200;
const MAX_SUGGESTIONS = 5;

const giversOf = (plugins: LoadedPlugins) => plugins.statuses.filter((status) => status.state === "loaded" && status.provides.includes("issues"));

/** Whether a loaded plugin gives advice. */
export function givesAdvice(plugins: LoadedPlugins): boolean {
  return giversOf(plugins).length > 0;
}

export async function adviceOn(
  deps: AdviceDeps,
  document: PluginIssuesRequest["document"],
  fields: FieldMap,
  data: Record<string, unknown>,
): Promise<DocumentAdvice> {
  const texts = documentTexts(fields, data);
  const givers = giversOf(deps.plugins);
  if (texts.length === 0 || givers.length === 0) return { items: [], failed: [] };

  const answers = await Promise.all(
    givers.map(async ({ name }) => {
      const hook = deps.plugins.servers.get(name)?.["issues"] as PluginIssuesHook;
      const { options = {}, collections: read = [] } = deps.named.find((plugin) => plugin.name === name) ?? {};
      try {
        const collections = Object.fromEntries(await Promise.all(read.map(async (collection) => [collection, await deps.entries(collection)] as const)));
        // A copy for each plugin: no plugin changes what another one reads.
        const request = structuredClone({ document, data, texts, options, collections });
        const answer: unknown = await withTimeout(Promise.resolve().then(() => hook(request)), deps.timeoutMs ?? TIMEOUT_MS);
        return { name, items: readIssues(name, answer, texts, read) };
      } catch (error) {
        deps.logger.error("Plugin gave no advice", { name, problem: error instanceof Error ? error.message : String(error) });
        return { name, items: null };
      }
    }),
  );
  return {
    items: answers.flatMap((answer) => answer.items ?? []).slice(0, MAX_ITEMS),
    failed: answers.filter((answer) => answer.items === null).map((answer) => answer.name),
  };
}

function readIssues(plugin: string, answer: unknown, texts: readonly PluginText[], collections: readonly string[]): Advice[] {
  if (!Array.isArray(answer)) throw new Error("`issues` did not return a list.");
  return answer.slice(0, MAX_ITEMS).map((item: unknown) => {
    const problem = issueProblem(item, texts, collections);
    if (problem) throw new Error(`\`issues\` returned an item that ${problem}.`);
    const { path, range, message, suggestions, add } = item as PluginIssue;
    const { text } = texts.find((candidate) => candidate.path === path)!;
    return { plugin, path, message, suggestions: (suggestions ?? []).slice(0, MAX_SUGGESTIONS), quote: range ? quoteAt(text, range) : null, add: add ?? null };
  });
}

/** Why an item is not a `PluginIssue` for these texts and collections, or null. */
function issueProblem(item: unknown, texts: readonly PluginText[], collections: readonly string[]): string | null {
  if (item === null || typeof item !== "object") return "is not an object";
  const { path, range, message, suggestions, add } = item as Record<string, unknown>;
  const text = texts.find((candidate) => candidate.path === path)?.text;
  if (text === undefined) return "has a `path` that is not the path of a text";
  if (typeof message !== "string" || message === "") return "has no `message`";
  if (suggestions !== undefined && !(Array.isArray(suggestions) && suggestions.every((entry) => typeof entry === "string"))) {
    return "has `suggestions` that are not a list of strings";
  }
  if (add !== undefined) {
    if (!isRecord(add) || typeof add["label"] !== "string" || add["label"] === "" || !isRecord(add["data"])) return "has an `add` that is not `{ label, collection, data }`";
    if (!collections.includes(add["collection"] as string)) return "has an `add` for a collection that the model does not give to the plugin";
  }
  if (range === undefined) return Array.isArray(suggestions) && suggestions.length > 0 ? "has `suggestions` without a `range` that they replace" : null;
  const { start, end } = (range ?? {}) as Record<string, unknown>;
  const inside = Number.isInteger(start) && Number.isInteger(end) && (start as number) >= 0 && (start as number) < (end as number) && (end as number) <= text.length;
  return inside ? null : "has a `range` outside its text";
}

function quoteAt(text: string, range: { start: number; end: number }): { text: string; occurrence: number } {
  const quote = text.slice(range.start, range.end);
  let occurrence = 0;
  for (let at = text.indexOf(quote); at !== -1 && at < range.start; at = text.indexOf(quote, at + 1)) occurrence++;
  return { text: quote, occurrence };
}

async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`No answer after ${ms / 1000} seconds.`)), ms);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}
