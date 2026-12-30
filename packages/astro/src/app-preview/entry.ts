/** The start of the renderer in the app: a web view that nobody sees, without a network. */

import { createApp } from "astro/app/entrypoint";
import { StaticPaths } from "astro:static-paths";
import { z } from "astro/zod";
import * as devalue from "devalue";
import { site } from "mica:model";
import { getRouteCache } from "mica:route-cache";

import type { ContentSource } from "@micacms/core";
import { idAtPath, innerFields, type FieldMap } from "@micacms/core/internal";

import { micaCollections } from "../index.js";
import { markFields } from "../preview/mark.js";
import { imported, marks, sizes, store, type Size } from "./content.js";
import { IMPORTED, namesOf } from "./imported.js";

export { sizes };

const app = createApp({ streaming: false });
// Astro answers an error of a template with an empty page. The app shows what the template said, as a build does.
const errorPage = app.renderError.bind(app);
app.renderError = (request, options) => {
  if (options.error) throw options.error;
  return errorPage(request, options);
};
/** The content root, from the project. */
export const root = (site.root ?? "content").replace(/^\.\//, "").replace(/\/$/, "");
const ROOT = `${root}/`;
/** How Astro notes an image in its store. */
const IMAGE = "__ASTRO_IMAGE_";

/** The texts of the content, by their path from its root, and its folders. */
const files = new Map<string, string>();
const folders = new Map<string, Map<string, "file" | "directory">>();
const log: string[] = [];
let marked = true;

function note(path: string): void {
  const parts = path.split("/");
  for (let at = parts.length - 1, type: "file" | "directory" = "file"; at >= 0; at--, type = "directory") {
    const folder = parts.slice(0, at).join("/");
    const names = folders.get(folder) ?? new Map<string, "file" | "directory">();
    folders.set(folder, names);
    if (names.has(parts[at]!)) return;
    names.set(parts[at]!, type);
  }
}

const source: ContentSource = {
  origin: "the app",
  read: async (path) => files.get(path) ?? null,
  list: async (path) => [...(folders.get(path) ?? [])].map(([name, type]) => ({ name, type })),
};
const collections = micaCollections(site, { source }) as unknown as Record<string, Collection>;

interface Entry {
  id: string;
  data: Record<string, unknown>;
}
interface Collection {
  schema: (context: { image: () => unknown }) => { parseAsync: (data: unknown) => Promise<Record<string, unknown>> };
  loader: { load: (context: unknown) => Promise<void> };
}

const fieldsOf = (name: string): FieldMap => (site.collections[name] ?? site.singletons?.[name])!.fields;

// The fields of a file that code imports: `interface/index.json` of a singleton, `people/alex/index.json` of an entry.
marks.add = (data, path) => {
  const [name = "", ...rest] = path.slice(ROOT.length).split("/");
  if (!marked || !path.startsWith(ROOT) || rest.at(-1) !== "index.json" || !(name in models)) return data;
  return markFields(fieldsOf(name), data as Record<string, unknown>, name, rest.slice(0, -1).join("/") || name);
};

/** Where the images of an entry are, as Astro's own store notes it. */
function imagePaths(value: unknown, path: Array<string | number> = [], found: Array<Array<string | number>> = []) {
  if (typeof value === "string" && value.startsWith(IMAGE)) found.push(path);
  else if (value && typeof value === "object") {
    for (const [key, inner] of Object.entries(value)) imagePaths(inner, [...path, Array.isArray(value) ? Number(key) : key], found);
  }
  return found;
}

/** A draft with an error is left out, as in `astro dev`, and stops nothing. */
let isTolerant = false;

async function load(name: string): Promise<void> {
  const { schema, loader } = collections[name]!;
  const parser = schema({ image: () => z.string().transform((path) => IMAGE + path) });
  const entries = new Map<string, unknown>();
  await loader.load({
    collection: name,
    ...(isTolerant ? { watcher: {} } : {}),
    store: {
      clear: () => entries.clear(),
      keys: () => [...entries.keys()],
      delete: (id: string) => entries.delete(id),
      set: ({ id, data }: Entry) => {
        const file = `${ROOT}${name in site.collections ? `${name}/${id}` : name}/index.json`;
        entries.set(id, { id, data: marked ? markFields(fieldsOf(name), data, name, id) : data, filePath: file, imageImports: imagePaths(data), collection: name });
        return true;
      },
    },
    logger: { info() {}, debug() {}, warn: (text: string) => log.push(text), error: (text: string) => log.push(text) },
    meta: { get() {}, set() {} },
    parseData: ({ data }: Entry) => parser.parseAsync(data),
    generateDigest: () => "",
  });
  // In the order of the IDs, as Astro writes its store.
  store.set(name, new Map([...entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))));
}

export interface Content {
  /** The texts of the content, by their path from its root. */
  files: Record<string, string>;
  /** The paths of all its files. */
  list: string[];
  sizes: Record<string, [number, number, string]>;
  /** The collections that Mica does not edit. */
  others: string;
  /** Without the marks for a tap on the page: the page is then as in a build. */
  plain?: boolean;
  /** Leaves out an entry with an error. */
  tolerant?: boolean;
}

/** Takes the whole content, once. A renderer lives until the next change: a template can keep what it read. */
export async function open(content: Content): Promise<string[]> {
  marked = !content.plain;
  isTolerant = content.tolerant ?? false;
  for (const [path, text] of Object.entries(content.files)) files.set(path, text);
  for (const path of content.list) note(path);
  for (const [path, [width, height, format]] of Object.entries(content.sizes)) sizes.set(ROOT + path, { width, height, format: format === "jpeg" ? "jpg" : format } satisfies Size);
  for (const [name, entries] of devalue.parse(content.others) as Map<string, Map<string, unknown>>) store.set(name, entries);
  for (const name of Object.keys(collections)) await load(name);
  return log;
}

/** Changes the content of a renderer that has made no page yet. `null`: the file is gone. */
export async function change(changes: Record<string, string | null>): Promise<void> {
  const names = new Set<string>();
  for (const [path, text] of Object.entries(changes)) {
    if (text === null) {
      files.delete(path);
      const at = path.lastIndexOf("/");
      folders.get(path.slice(0, at))?.delete(path.slice(at + 1));
    } else {
      files.set(path, text);
      note(path);
    }
    const name = path.split("/")[0]!;
    if (name in collections) names.add(name);
  }
  for (const name of names) await load(name);
  getRouteCache(app.manifest).clearAll();
}

interface Route {
  route: string;
  type: string;
  pathname?: string;
  pattern: RegExp;
}
const routes = (): Route[] => app.manifest.routes.map((one: { routeData: Route }) => one.routeData);
const trim = (path: string): string => path.replace(/\/$/, "") || "/";
const pathsOf = async (some: Route[]): Promise<string[]> => {
  const one = { manifest: { ...app.manifest, routes: some.map((routeData) => ({ routeData })) }, getComponentByRoute: app.getComponentByRoute?.bind(app), routeCache: getRouteCache(app.manifest) };
  return (await new StaticPaths(one).getAll()).map((path: { pathname: string }) => path.pathname);
};
const known = new Map<string, Set<string>>();

async function has(route: Route, path: string): Promise<boolean> {
  const paths = known.get(route.route) ?? new Set((await pathsOf([route])).map(trim));
  known.set(route.route, paths);
  return paths.has(trim(path));
}

/** The address of a page as the build gives it to the templates: with a slash at its end. */
function addressIn(route: Route, path: string): string {
  const { buildFormat, trailingSlash } = app.manifest;
  return route.type === "page" && buildFormat === "directory" && trailingSlash !== "never" && !path.endsWith("/") ? `${path}/` : path;
}

/** A marker in an address that a template made with `encodeURIComponent`: the link must work. */
const ENCODED_MARKER = /%E2%81%A4(?:%EF%B8%8[0-9A-F])+/g;

export interface Page {
  status: number;
  type: string;
  text: string;
  /** For what is no text, in place of `text`. */
  base64?: string;
}

export async function render(path: string): Promise<Page> {
  const url = new URL(path, app.manifest.site ?? "https://preview.invalid");
  const asked = decodeURI(url.pathname);
  if (asked.startsWith(IMPORTED)) {
    const data = imported(asked.slice(IMPORTED.length, -3));
    return { status: 200, type: "text/javascript", text: `const data = ${JSON.stringify(data)};\n${namesOf(Object.keys(data as object))}` };
  }
  // Several routes can fit an address: the page is of the first one that has it.
  let routeData: Route | undefined;
  for (const route of routes()) {
    const pathname = addressIn(route, asked);
    if (!route.pattern.test(pathname) || !(route.pathname || (await has(route, pathname)))) continue;
    routeData = route;
    url.pathname = pathname;
    break;
  }
  if (!routeData) return { status: 404, type: "text/html", text: "" };
  const response = await app.render(new Request(url), { routeData });
  const type = response.headers.get("content-type") ?? "text/html";
  if (/text|json|xml|svg/.test(type)) return { status: response.status, type, text: (await response.text()).replace(ENCODED_MARKER, "") };
  const bytes = new Uint8Array(await response.arrayBuffer());
  let raw = "";
  for (let at = 0; at < bytes.length; at += 8192) raw += String.fromCharCode(...bytes.subarray(at, at + 8192));
  return { status: response.status, type, text: "", base64: btoa(raw) };
}

/** The pages with one address, such as the home page and the lists. */
export const fixedPages = (): string[] => routes().flatMap(({ type, pathname }) => (type === "page" && pathname ? [pathname] : []));

/** One path of each route, or all of them. */
export async function paths(all: boolean): Promise<string[]> {
  const found: string[] = [];
  for (const route of routes()) {
    if (route.type !== "page" && route.type !== "endpoint") continue;
    const some = route.pathname ? [route.pathname] : await pathsOf([route]);
    found.push(...(all ? some : some.slice(0, 1)));
  }
  return [...new Set(found)];
}

const fieldPaths = (fields: FieldMap, before = ""): string[] =>
  Object.entries(fields).flatMap(([key, field]) => [before + key, ...innerFields(field).flatMap((inner) => fieldPaths(inner, `${before}${key}.`))]);

/** The paths of the fields of each collection and singleton, for a tap on the page. */
export const models: Record<string, string[]> = Object.fromEntries(
  Object.entries({ ...site.collections, ...site.singletons }).map(([name, { fields }]) => [name, [...new Set(fieldPaths(fields))]]),
);

/** The documents whose page this path can be, the most specific one first. */
export function documentsAt(path: string): Array<{ document: string; id: string | null; locale: string | null }> {
  const wanted = trim(decodeURI(path));
  const found: Array<{ document: string; id: string | null; locale: string | null; weight: number }> = [];
  for (const [name, { url }] of Object.entries(site.collections)) {
    const match = url ? idAtPath(trim(url), wanted, site) : null;
    if (match && store.get(name)?.has(match.id)) found.push({ document: name, id: match.id, locale: match.locale, weight: match.literal });
  }
  for (const [name, { url }] of Object.entries(site.singletons ?? {})) {
    const match = url ? idAtPath(trim(url), wanted, site) : null;
    if (match) found.push({ document: name, id: null, locale: match.locale, weight: wanted.length + 1 });
  }
  return found.sort((a, b) => b.weight - a.weight).map(({ weight: _, ...one }) => one);
}
