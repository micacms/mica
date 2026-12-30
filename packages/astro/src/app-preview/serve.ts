#!/usr/bin/env node
/**
 * The live preview of a self-hosted Mica from the bundle: the pages of the website with the drafts, without Vite, a
 * package manager or the packages of the website. It needs Node, this folder and the package `sharp`.
 *
 *   MICA_PREVIEW_BUNDLE    the folder of the bundle (`/bundle`)
 *   MICA_PREVIEW_CONTENT   the content root in Mica's clone, read-only (`/mica/repository/content`)
 *   MICA_PREVIEW_EDITOR    the origins of the editor, with commas between them
 *
 * It answers on port 4321, behind Mica's gate, and tells Mica its state on port 4380. After a change of the content or
 * of the bundle, a new renderer takes over as soon as it is ready. The one before answers until then, and also stays
 * when the new one does not start.
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync, watch, type FSWatcher } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { extname, join } from "node:path";
import { Worker } from "node:worker_threads";

import sharp from "sharp";

import { Drafts, inside } from "./drafts.js";
import type { Page } from "./entry.js";
import type { Manifest } from "./finish.js";
import type { Changes } from "./follow.js";
import { IMPORTED } from "./imported.js";
import type { Answer, WorkerData } from "./serve-worker.js";

const env = process.env;
const BUNDLE = env["MICA_PREVIEW_BUNDLE"] ?? "/bundle";
const CONTENT = env["MICA_PREVIEW_CONTENT"] ?? "/mica/repository/content";
const EDITORS = env["MICA_PREVIEW_EDITOR"] ?? "";
const PORT = Number(env["PORT"] ?? 4321);
const STATUS_PORT = Number(env["MICA_PREVIEW_STATUS_PORT"] ?? 4380);
const FORMAT = 1;
/** A save writes several files. */
const PAUSE = 100;
/** The watcher can miss a change, such as a new clone: a look at all files finds it. */
const LOOK = 10_000;
/** How long a page waits for a change before it asks again: less than a proxy waits. */
const HOLD = 25_000;
/** The pictures in memory, in bytes. */
const PICTURES = 64 * 1024 * 1024;
const WIDEST = 2400;

const TYPES: Record<string, string> = {
  html: "text/html", js: "text/javascript", mjs: "text/javascript", css: "text/css", json: "application/json", svg: "image/svg+xml", jpg: "image/jpeg", jpeg: "image/jpeg",
  png: "image/png", webp: "image/webp", avif: "image/avif", gif: "image/gif", ico: "image/x-icon", woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf", txt: "text/plain",
  xml: "application/xml", mp4: "video/mp4", mp3: "audio/mpeg", m4a: "audio/mp4", pdf: "application/pdf", wasm: "application/wasm", webmanifest: "application/manifest+json",
};
const typeOf = (path: string): string => {
  const type = TYPES[extname(path).slice(1).toLowerCase()] ?? "application/octet-stream";
  return /^text|json|xml/.test(type) ? `${type}; charset=utf-8` : type;
};
const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const status = { state: "waiting", since: new Date().toISOString(), commit: null as string | null, reason: null as string | null, lines: [] as string[] };
function say(text: string): void {
  console.log(`[mica-preview] ${text}`);
  status.lines = [...status.lines, text.slice(0, 500)].slice(-50);
}
function now(state: "waiting" | "starting" | "running" | "failed", reason: string | null = null): void {
  if (state !== status.state) status.since = new Date().toISOString();
  Object.assign(status, { state, reason });
}

/** One thread with the content of one version. */
class Renderer {
  readonly pages = new Map<string, Promise<Page>>();
  readonly #waiting = new Map<number, { done: (page: Page) => void; fail: (error: Error) => void }>();
  #next = 0;
  #isOld = false;

  private constructor(
    readonly worker: Worker,
    readonly version: string,
    readonly manifest: Manifest,
  ) {
    worker.on("message", (answer: Answer) => {
      if ("ready" in answer) return;
      const one = this.#waiting.get(answer.id);
      this.#waiting.delete(answer.id);
      if ("page" in answer) one?.done(answer.page);
      else one?.fail(new Error(answer.error));
      this.#endWhenDone();
    });
    worker.on("exit", () => {
      for (const { fail } of this.#waiting.values()) fail(new Error("The preview starts again."));
      this.#waiting.clear();
    });
  }

  static async start(drafts: Drafts, manifest: Manifest): Promise<Renderer> {
    const { version } = drafts;
    const data: WorkerData = { bundle: BUNDLE, content: CONTENT, manifest, list: drafts.list, sizes: drafts.sizes };
    // None of this process's settings: the templates run in there.
    const worker = new Worker(new URL("./serve-worker.js", import.meta.url), { workerData: data, env: { NODE_ENV: "production" } });
    const problems = await new Promise<string[]>((done, fail) => {
      worker.once("message", (answer: Answer) => "ready" in answer && done(answer.problems));
      worker.once("error", fail);
      worker.once("exit", () => fail(new Error("The renderer stopped.")));
    });
    for (const problem of problems) say(problem);
    return new Renderer(worker, version, manifest);
  }

  page(path: string): Promise<Page> {
    const known = this.pages.get(path);
    if (known) return known;
    const made = new Promise<Page>((done, fail) => {
      const id = this.#next++;
      this.#waiting.set(id, { done, fail });
      this.worker.postMessage({ id, path });
    });
    this.pages.set(path, made);
    // The page that is open asks for the same HTML again; an error can be over the next time.
    made.catch(() => this.pages.delete(path));
    if (this.pages.size > 50) this.pages.delete(this.pages.keys().next().value!);
    return made;
  }

  /** Another one took over: this one ends after its last page. */
  retire(): void {
    this.#isOld = true;
    this.#endWhenDone();
  }
  #endWhenDone(): void {
    if (this.#isOld && this.#waiting.size === 0) void this.worker.terminate();
  }
}

const drafts = new Drafts(CONTENT, sharp);
let current: Renderer | null = null;
const listeners = new Set<() => void>();
const pictures = new Map<string, Buffer>();

let bundleTime = 0;
let isBusy = false;
let isAsked = false;

/** Brings the preview to the content and the bundle of now. A change while it works comes right after. */
async function refresh(): Promise<void> {
  if (isBusy) return void (isAsked = true);
  isBusy = true;
  try {
    do {
      isAsked = false;
      await bringUpToDate();
    } while (isAsked);
  } catch (error) {
    say(`The preview could not read the newest content: ${describe(error)}`);
    if (!current) now("failed", "The preview could not start. It tries again.");
  } finally {
    isBusy = false;
  }
}

async function bringUpToDate(): Promise<void> {
  const file = join(BUNDLE, "manifest.json");
  const time = await stat(file).then(({ mtimeMs }) => mtimeMs, () => 0);
  if (time === 0) return now("waiting", "The preview waits for the templates of the website.");
  if (!existsSync(join(CONTENT, ".mica/schema.json"))) return now("waiting", "The preview waits for Mica's copy of the content.");
  const isNewBundle = time !== bundleTime;
  if (!(await drafts.look()) && !isNewBundle && current) return;
  if (!current) now("starting");
  const manifest = JSON.parse(readFileSync(file, "utf8")) as Manifest;
  if (manifest.format !== FORMAT) throw new Error(`The bundle has the format ${manifest.format}, and this preview reads ${FORMAT}.`);
  const model = createHash("sha256").update(readFileSync(join(CONTENT, ".mica/schema.json"))).digest("hex");
  if (model !== manifest.model && (isNewBundle || !current)) say("The content model is another one than the one of the templates. The preview needs a new bundle.");
  const began = performance.now();
  const next = await Renderer.start(drafts, manifest);
  bundleTime = time;
  current?.retire();
  // Without a change of the content, no page asks for it: the next load has the new templates.
  current = next;
  const { worker } = next;
  worker.on("error", (error) => say(`The renderer stopped: ${describe(error)}`));
  worker.on("exit", () => {
    if (current !== next) return;
    current = null;
    now("starting");
    setTimeout(() => void refresh(), 1000);
  });
  status.commit = manifest.commit;
  now("running");
  say(`The content is ready after ${Math.round(performance.now() - began)} ms.`);
  for (const listener of [...listeners]) listener();
}

let watcher: FSWatcher | null = null;
let watched = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
/** Mica can make its clone again: the folder is then another one. */
async function watchContent(): Promise<void> {
  const inode = await stat(CONTENT).then(({ ino }) => ino, () => 0);
  if (inode === watched) return;
  watcher?.close();
  watcher = null;
  watched = inode;
  if (!inode) return;
  try {
    watcher = watch(CONTENT, { recursive: true }, () => {
      clearTimeout(timer);
      timer = setTimeout(() => void refresh(), PAUSE);
    });
    watcher.on("error", () => (watched = 0));
  } catch (error) {
    say(`Changes show after some seconds, because the folder cannot be watched: ${describe(error)}`);
  }
}

function send(response: ServerResponse, code: number, type: string, body: string | Uint8Array, headers: Record<string, string> = {}): void {
  response.writeHead(code, { "content-type": type, "content-length": Buffer.byteLength(body), "cache-control": "no-store", "x-robots-tag": "noindex", "x-content-type-options": "nosniff", ...headers });
  response.end(response.req.method === "HEAD" ? undefined : body);
}
const plain = "text/plain; charset=utf-8";

/** Answers when there is another version than the one of the page, or after a while. */
function changes(response: ServerResponse, since: string): void {
  const answer = (): void => {
    listeners.delete(answer);
    clearTimeout(wait);
    const version = current?.version ?? since;
    const body: Changes = { version, changed: version === since ? [] : drafts.changedSince(since) };
    send(response, 200, typeOf("a.json"), JSON.stringify(body));
  };
  const wait = setTimeout(answer, HOLD);
  response.on("close", () => {
    listeners.delete(answer);
    clearTimeout(wait);
  });
  if (current && current.version !== since) answer();
  else listeners.add(answer);
}

/** A picture of the content, as large as the page needs it. */
async function picture(response: ServerResponse, path: string, query: URLSearchParams): Promise<void> {
  const root = `${current!.manifest.root}/`;
  const file = path.startsWith(root) ? join(CONTENT, path.slice(root.length)) : null;
  const facts = file ? await stat(file).catch(() => null) : null;
  if (!file || !facts?.isFile()) return send(response, 404, plain, "There is no such picture.");
  const number = (name: string): number | undefined => {
    const value = Math.round(Number(query.get(name)));
    return value > 0 ? Math.min(value, WIDEST) : undefined;
  };
  const [width, height] = [number("w"), number("h")];
  if (/\.(svg|gif)$/i.test(path) || (!width && !height)) return send(response, 200, typeOf(path), await readFile(file));
  const fit = (["cover", "contain", "fill", "inside", "outside"] as const).find((name) => name === query.get("fit")) ?? "cover";
  const key = [path, facts.mtimeMs, width, height, fit, query.get("pos")].join(" ");
  let made = pictures.get(key);
  if (!made) {
    const size = { ...(width ? { width } : {}), ...(height ? { height } : {}), fit, withoutEnlargement: true };
    const make = (position?: string) => sharp(file).rotate().resize({ ...size, ...(position ? { position } : {}) }).toFormat("webp", { quality: 75, effort: 1 }).toBuffer();
    // `sharp` does not know each position of CSS.
    const image = await make(query.get("pos") ?? undefined)
      .catch(() => make())
      .catch(() => null);
    // Such as the pointer of a photo that Git LFS did not load.
    if (!image) return send(response, 404, plain, "This file is no picture.");
    made = image;
    pictures.set(key, made);
    let all = [...pictures.values()].reduce((sum, one) => sum + one.length, 0);
    for (const [name, one] of pictures) {
      if (all <= PICTURES) break;
      pictures.delete(name);
      all -= one.length;
    }
  }
  send(response, 200, "image/webp", made);
}

const escape = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const notice = (text: string, detail = ""): string =>
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{font:16px system-ui;margin:20vh 2rem;color:#666}pre{white-space:pre-wrap;font-size:13px}</style><p>${escape(text)}</p>${detail && `<pre>${escape(detail)}</pre>`}`;

/** A page with an error has no script of the website: it loads again after the next change, which can repair it. */
const waitForChange = (version: string): string =>
  `<script>const next=()=>fetch("${IMPORTED}changes?since=${version}").then((r)=>r.json()).then((now)=>now.version==="${version}"?next():location.reload()).catch(()=>setTimeout(next,3000));next()</script>`;

async function answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
  if (request.method !== "GET" && request.method !== "HEAD") return send(response, 405, plain, "");
  const url = new URL(request.url ?? "/", "http://preview.invalid");
  const path = inside(decodeURIComponent(url.pathname));
  if (path === null) return send(response, 404, plain, "");
  // Vite answered such a request as soon as it ran: so does this, for Mica's look at the preview.
  if (request.method === "HEAD" && path === "/") return send(response, current ? 200 : 503, plain, "");
  if (path === `${IMPORTED}changes`) return changes(response, url.searchParams.get("since") ?? "");
  const renderer = current;
  if (!renderer) return send(response, 503, typeOf("a.html"), notice("The preview is starting. This page loads again by itself."), { refresh: "2" });
  if (path.startsWith("/_media/")) return picture(response, path.slice("/_media/".length), url.searchParams);
  if (extname(path)) {
    const file = join(BUNDLE, "client", path);
    if ((await stat(file).catch(() => null))?.isFile()) return send(response, 200, typeOf(path), await readFile(file));
  }
  let page: Page;
  try {
    page = await renderer.page(url.pathname);
    if (page.status === 404 && !extname(path)) {
      const own = await renderer.page("/404").catch(() => null);
      if (own?.text) page = { ...own, status: 404 };
    }
  } catch (error) {
    return send(response, 500, typeOf("a.html"), notice("The website cannot show this page.", describe(error)) + waitForChange(renderer.version));
  }
  const isPage = page.type.startsWith("text/html");
  const type = /^text/.test(page.type) && !page.type.includes("charset") ? `${page.type}; charset=utf-8` : page.type;
  const body = page.base64 ? Buffer.from(page.base64, "base64") : isPage ? page.text.replace(/<html/i, `<html data-mica-version="${renderer.version}" data-mica-editors="${escape(EDITORS)}"`) : page.text;
  // A page can use this address and the hosts that the website names, and nothing else.
  const rules = `default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob: ${renderer.manifest.hosts.join(" ")}; form-action 'none'`;
  send(response, page.status, type, body, isPage ? { "content-security-policy": rules } : {});
}

sharp.cache(false);
createServer((request, response) => {
  answer(request, response).catch((error: unknown) => {
    if (response.headersSent) return response.destroy();
    send(response, error instanceof URIError ? 400 : 500, plain, "");
    if (!(error instanceof URIError)) say(describe(error));
  });
}).listen(PORT, "0.0.0.0");
createServer((request, response) => {
  if (request.url === "/status") send(response, 200, typeOf("a.json"), JSON.stringify(status));
  else send(response, 404, plain, "");
}).listen(STATUS_PORT, "0.0.0.0");
for (const signal of ["SIGTERM", "SIGINT"] as const) process.on(signal, () => process.exit(0));

const look = async (): Promise<void> => {
  await watchContent();
  await refresh();
};
await look();
setInterval(() => void look(), LOOK);
