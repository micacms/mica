/** The start of the renderer: in the app a web view that nobody sees, on a server a thread. It has no network. */

import { createApp } from "astro/app/entrypoint";
import { StaticPaths } from "astro:static-paths";
import { z } from "astro/zod";
import * as devalue from "devalue";
import { getEnvironment } from "mica:environment";
import { site } from "mica:model";
import { getRouteCache } from "mica:route-cache";

import type { ContentSource } from "@micacms/core";
import { idAtPath, innerFields, type FieldMap } from "@micacms/core/internal";

import { micaCollections } from "../index.js";
import { markFields } from "../preview/mark.js";
import { imported, marks, sizes, store, type Size } from "./content.js";
import { IMPORTED, type Content, type Page, type RoutePaths } from "./contract.js";
import { namesOf } from "./imported.js";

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
/** Marks an image between the schema and the store. */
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
  origin: "the host",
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

/** Takes the marks from the images of an entry, and gives the places of the images: Astro's own store has plain paths, with these places beside them. */
function takeImages(value: unknown, path: Array<string | number> = [], found: Array<Array<string | number>> = []) {
  if (!value || typeof value !== "object") return found;
  for (const [key, inner] of Object.entries(value)) {
    const place = [...path, Array.isArray(value) ? Number(key) : key];
    if (typeof inner === "string" && inner.startsWith(IMAGE)) {
      (value as Record<string, unknown>)[key] = inner.slice(IMAGE.length);
      found.push(place);
    } else takeImages(inner, place, found);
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
        const imageImports = takeImages(data);
        entries.set(id, { id, data: marked ? markFields(fieldsOf(name), data, name, id) : data, filePath: file, imageImports, collection: name });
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
  known.clear();
}

interface Route {
  route: string;
  type: string;
  pathname?: string;
  pattern: RegExp;
  prerender: boolean;
  /** `internal`: one of Astro's own, such as for actions. */
  origin: string;
  /** The addresses of the languages without a page of their own (`i18n.fallback`). */
  fallbackRoutes: Route[];
}
const routes = (): Route[] => app.manifest.routes.map((one: { routeData: Route }) => one.routeData);
const trim = (path: string): string => path.replace(/\/$/, "") || "/";

/** Astro's `base`, such as `/docs`, or nothing. Astro's own paths of the routes do not have it. */
const base = trim(app.manifest.base ?? "/").replace(/^\/$/, "");
const withoutBase = (path: string): string => (base && (path === base || path.startsWith(`${base}/`)) ? path.slice(base.length) || "/" : path);
const withBase = (path: string): string => (base && path === "/" && app.manifest.trailingSlash === "never" ? base : base + path);

/** A page that a server makes for each address, because it has no `getStaticPaths`. */
async function isOnDemand(route: Route): Promise<boolean> {
  if (route.pathname || !["page", "endpoint"].includes(route.type)) return false;
  const component = (await getEnvironment(app.manifest).getComponentByRoute(app.manifest, route)) as { getStaticPaths?: unknown };
  if (component.getStaticPaths) return false;
  // Astro asks for the paths of each page that it thinks is made in the build.
  route.prerender = false;
  app.manifest.serverLike = true;
  return true;
}

/** The paths of a route and of its fallbacks, or null when it takes each address. */
const known = new Map<Route, Promise<Array<{ pathname: string; route: Route }> | null>>();
function pathsOf(route: Route): Promise<Array<{ pathname: string; route: Route }> | null> {
  const find = async () => {
    if (await isOnDemand(route)) return null;
    const one = { manifest: { ...app.manifest, routes: [{ routeData: route }] }, routeCache: getRouteCache(app.manifest) };
    return new StaticPaths(one).getAll();
  };
  const found = known.get(route) ?? find();
  known.set(route, found);
  return found;
}

/** The address of a page as the build gives it to the templates: with a slash at its end, or without. */
function addressIn(route: Route, path: string): string {
  const { buildFormat, trailingSlash } = app.manifest;
  if (trailingSlash === "never") return trim(path);
  return route.type === "page" && buildFormat === "directory" && !path.endsWith("/") ? `${path}/` : path;
}

/** The route of an address, as Astro writes it. Several can fit: the page is of the first one that has it. */
async function routeAt(path: string): Promise<{ route: Route; pathname: string } | null> {
  for (const main of routes()) {
    for (const route of [main, ...main.fallbackRoutes]) {
      const pathname = addressIn(route, path);
      if (!route.pattern.test(pathname)) continue;
      if (route.pathname) return { route, pathname };
      const all = await pathsOf(main);
      if (!all || all.some((one) => one.route === route && trim(one.pathname) === trim(pathname))) return { route, pathname };
    }
  }
  return null;
}

const escape = (text: string): string => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
/** A redirect as a page, as a build writes it: a host needs no way of its own for it. */
function redirect(location: string): Page {
  const site = app.manifest.site ? new URL(app.manifest.site).origin : "";
  const to = escape(site && location.startsWith(`${site}/`) ? location.slice(site.length) : location);
  return { status: 200, type: "text/html", text: `<!doctype html><html><head><title>${to}</title><meta http-equiv="refresh" content="0;url=${to}"></head><body><a href="${to}">${to}</a></body></html>` };
}

/** A marker in an address that a template made with `encodeURIComponent`: the link must work. */
const ENCODED_MARKER = /%E2%81%A4(?:%EF%B8%8[0-9A-F])+/g;

export async function render(path: string): Promise<Page> {
  const url = new URL(path, app.manifest.site ?? "https://preview.invalid");
  const asked = withoutBase(decodeURI(url.pathname));
  if (asked.startsWith(IMPORTED)) {
    const data = imported(asked.slice(IMPORTED.length, -3));
    return { status: 200, type: "text/javascript", text: `const data = ${JSON.stringify(data)};\n${namesOf(Object.keys(data as object))}` };
  }
  const found = await routeAt(asked);
  if (!found) return { status: 404, type: "text/html", text: "" };
  url.pathname = withBase(found.pathname);
  const response = await app.render(new Request(url), { routeData: found.route });
  const location = response.headers.get("location");
  if (location && response.status >= 300 && response.status < 400) return redirect(location);
  const type = response.headers.get("content-type") ?? "text/html";
  if (/text|json|xml|svg/.test(type)) {
    const text = (await response.text()).replace(ENCODED_MARKER, "");
    // A file of a static website has no status: Astro gives 404 to a page without a language in its address, and writes it.
    const isFile = response.status === 404 && found.route.prerender && found.route.route !== "/404" && text !== "";
    return { status: isFile ? 200 : response.status, type, text };
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  let raw = "";
  for (let at = 0; at < bytes.length; at += 8192) raw += String.fromCharCode(...bytes.subarray(at, at + 8192));
  return { status: response.status, type, text: "", base64: btoa(raw) };
}

/** The pages with one address, such as the home page and the lists. */
export const fixedPages = (): string[] => routes().flatMap(({ type, pathname }) => (type === "page" && pathname ? [withBase(pathname)] : []));

/** The pages and endpoints of the website, with the paths of each. `null`: it takes each address. */
export async function paths(): Promise<RoutePaths[]> {
  const found: RoutePaths[] = [];
  for (const main of routes()) {
    if ((main.type !== "page" && main.type !== "endpoint") || main.origin === "internal") continue;
    const isPage = main.type === "page";
    try {
      const all = await pathsOf(main);
      for (const route of [main, ...main.fallbackRoutes]) found.push({ route: route.route, isPage, paths: all && all.flatMap((one) => (one.route === route ? [withBase(one.pathname)] : [])) });
    } catch (error) {
      found.push({ route: main.route, isPage, paths: [], error: String(error) });
    }
  }
  return found;
}

const fieldPaths = (fields: FieldMap, before = ""): string[] =>
  Object.entries(fields).filter(([, { kind }]) => kind !== "id").flatMap(([key, field]) => [before + key, ...innerFields(field).flatMap((inner) => fieldPaths(inner, `${before}${key}.`))]);

/** The paths of the fields of each collection and singleton, for a tap on the page. Not the ID: it is an address, and templates read it for links and lists. */
export const models: Record<string, string[]> = Object.fromEntries(
  Object.entries({ ...site.collections, ...site.singletons }).map(([name, { fields }]) => [name, [...new Set(fieldPaths(fields))]]),
);

/** The documents whose page this path can be, the most specific one first. */
export function documentsAt(path: string): Array<{ document: string; id: string | null; locale: string | null }> {
  const wanted = trim(withoutBase(decodeURI(path)));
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
