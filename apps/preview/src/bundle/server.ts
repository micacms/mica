/**
 * The preview from a bundle (ADR 61): the pages of the website with the drafts of now, without a dev server, a package
 * manager or the packages of the website.
 *
 * After a change of the content or of the bundle, a new renderer takes over as soon as it is ready. The one before
 * answers until then, and stays when the new one does not start. Templates that do not start stop no draft: the ones
 * before go on with the content of now.
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync, watch, type FSWatcher } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join } from "node:path";

import { CHANGES, EDITORS, MEDIA, VERSION, type Changes, type Page } from "@micacms/astro/app-preview/contract";
import sharp from "sharp";

import type { StatusBoard } from "../status.js";
import { Drafts, inside } from "./drafts.js";
import { send, sendFile, typeOf } from "./files.js";
import { pictureCache } from "./pictures.js";
import { Renderer, type Bundle, type RendererOptions } from "./renderer.js";
import { commitBefore, isSynced, newestCommit, openBundle } from "./volume.js";

/** In milliseconds. */
const TIMES = {
  /** A save writes several files. */
  pause: 100,
  /** The watcher can miss a change, such as a new clone: a look at all files finds it. */
  look: 10_000,
  /** How long a page waits for a change before it asks again: less than a proxy or a stop of Mica waits. */
  hold: 10_000,
  /** How long a change waits for a page that is in work. */
  patience: 3000,
  /** At most one update in this time, so that an open page stays calm while somebody types. The first one comes at once. */
  calm: 3000,
  /** How long an open page takes to ask for its new HTML. */
  asks: 200,
  /** After a page, before the next renderer starts: the page and its pictures come first. */
  rest: 700,
  startLimit: 120_000,
  pageLimit: 30_000,
  /** After a start that failed, before the next try with the same content. It doubles up to five minutes. */
  retry: 15_000,
};
const LONGEST_RETRY = 300_000;
/** The pictures in memory, in bytes. */
const PICTURES = 128 * 1024 * 1024;
const WIDEST = 2400;
const NO_TEMPLATES = "Mica has no templates for the preview yet. The CI of the website pushes them with `mica preview push`.";

export interface BundlePreviewOptions {
  /** Mica's volume. */
  volume: string;
  /** The content root in Mica's clone. */
  content: string;
  /** The origins of the editor. */
  editors: string[];
  port: number;
  board: Pick<StatusBoard, "set" | "commit">;
  say(text: string): void;
  times?: Partial<typeof TIMES>;
}

export interface BundlePreview {
  port: number;
  close(): Promise<void>;
}

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, Math.max(0, ms)));
const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const plain = "text/plain; charset=utf-8";
const html = typeOf("a.html");

export async function bundlePreview({ volume, content, editors, port, board, say, times }: BundlePreviewOptions): Promise<BundlePreview> {
  const time = { ...TIMES, ...times };
  const drafts = new Drafts(content, sharp);
  const pictures = pictureCache(PICTURES);
  const options: RendererOptions = { pictures, say, startLimit: time.startLimit, pageLimit: time.pageLimit };
  const versionOf = ({ bundle, content }: { bundle: Bundle; content: string }): string => `${bundle.commit.slice(0, 12)}-${content}`;

  let isClosed = false;
  let current: Renderer | null = null;
  /** The bundle that ran last. It stays when its thread ends. */
  let used: Bundle | null = null;
  /** The bundle before: a page that is open can still ask for its scripts and styles. */
  let before: Bundle | null = null;
  /** The next renderer, with the content of its start: a change of a text is then ready sooner. Only while somebody looks at pages. */
  let spare: Promise<Renderer> | null = null;
  let spareTimer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  /** The last start that failed. */
  let failed: { version: string; until: number; wait: number } | null = null;
  /** The newest templates, when they did not start, and the ones that run in their place until the next try. */
  let refused: { commit: string; instead: string; until: number; wait: number } | null = null;
  /** Mica synced and brought no templates: the log says it once. */
  let isMissing = false;
  let isBusy = false;
  let isAsked = false;
  let tookOver = -time.calm;
  /** What the watcher named since the last look; null: look at all files. */
  let named: Set<string> | null = null;

  /** Starts the next renderer, when nobody asks for a page any more for a moment. */
  function prepare(): void {
    clearTimeout(spareTimer);
    spareTimer = setTimeout(() => {
      if (spare || !current || isClosed) return;
      if (isBusy || current.isBusy) return prepare();
      spare = Renderer.start(drafts, current.bundle, options);
      // Without it, the next change starts one.
      spare.catch(() => (spare = null));
    }, time.rest);
  }

  /** The spare renderer with the content of now, or null. */
  async function takeSpare(bundle: Bundle): Promise<Renderer | null> {
    const one = await spare?.catch(() => null);
    spare = null;
    if (!one) return null;
    if (one.bundle.commit === bundle.commit && (await one.take(drafts).catch(() => false))) return one;
    one.retire();
    return null;
  }

  /** Brings the preview to the content and the bundle of now. A change while it works comes right after. */
  async function refresh(): Promise<void> {
    if (isBusy) return void (isAsked = true);
    isBusy = true;
    try {
      do {
        // Two renderers at once would slow each other down. What changes in the meantime comes along.
        await Promise.race([current?.rest(), sleep(time.patience)]);
        if (current) await sleep(tookOver + time.calm - performance.now());
        isAsked = false;
        await bringUpToDate();
        // The open page now asks for its new HTML: that comes before the next change.
        if (isAsked) await sleep(time.asks);
      } while (isAsked && !isClosed);
    } catch (error) {
      named = null;
      say(describe(error));
      if (!current) board.set("failed", describe(error));
    } finally {
      isBusy = false;
    }
  }

  async function bringUpToDate(): Promise<void> {
    const newest = newestCommit(volume) ?? used?.commit;
    const commit = refused && refused.commit === newest && performance.now() < refused.until ? refused.instead : newest;
    if (!commit) {
      if (!isSynced(volume)) return board.set("waiting", "The preview waits for the templates of the website.");
      if (!isMissing) say(NO_TEMPLATES);
      isMissing = true;
      return board.set("failed", NO_TEMPLATES);
    }
    const schema = join(content, ".mica/schema.json");
    if (!existsSync(schema)) return current ? undefined : board.set("waiting");
    const some = named;
    named = new Set();
    await drafts.look(some ?? undefined);
    const version = `${commit.slice(0, 12)}-${drafts.version}`;
    if (current && versionOf(current) === version) return;
    if (failed?.version === version && performance.now() < failed.until) return;

    const isNewBundle = commit !== used?.commit;
    if (!current) board.set("starting");
    const began = performance.now();
    clearTimeout(spareTimer);
    let next: Renderer;
    try {
      const bundle = isNewBundle ? openBundle(volume, commit) : used!;
      if (isNewBundle && bundle.manifest.problems.length > 0) say(`These pages do not work in the preview: ${bundle.manifest.problems.join("; ")}`);
      if (isNewBundle && createHash("sha256").update(readFileSync(schema)).digest("hex") !== bundle.manifest.model) {
        say("The content model is not the one that the templates were built with. New fields show after the next `npx mica preview push`.");
      }
      next = (await takeSpare(bundle)) ?? (await Renderer.start(drafts, bundle, options));
    } catch (error) {
      const last = isNewBundle ? (used?.commit ?? commitBefore(volume)) : null;
      if (last && last !== commit) {
        const wait = refused?.commit === commit ? Math.min(refused.wait * 2, LONGEST_RETRY) : time.retry;
        refused = { commit, instead: last, wait, until: performance.now() + wait };
        say(`The preview keeps the templates ${last.slice(0, 12)}. The new ones, ${commit.slice(0, 12)}, do not start: ${describe(error)}`);
        return bringUpToDate();
      }
      const wait = failed?.version === version ? Math.min(failed.wait * 2, LONGEST_RETRY) : time.retry;
      failed = { version, wait, until: performance.now() + wait };
      throw error;
    }
    if (isClosed) return next.retire();
    failed = null;
    if (commit === newest) refused = null;
    tookOver = performance.now();
    const old = current;
    current = next;
    old?.retire();
    // The pages of new templates are new too. A thread that ended does not warm again: that can be what stopped it.
    if (isNewBundle) {
      before = used;
      used = next.bundle;
      next.warm();
    }
    next.worker.on("exit", () => {
      if (current !== next || isClosed) return;
      current = null;
      board.set("starting");
      setTimeout(() => void refresh(), 1000);
    });
    board.commit(commit);
    board.set("running");
    say(`The ${isNewBundle ? `templates ${commit.slice(0, 12)} and the content are` : "content is"} ready after ${Math.round(performance.now() - began)} ms.`);
    for (const listener of [...listeners]) listener();
  }

  let watcher: FSWatcher | null = null;
  let watched = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Mica can make its clone again: the folder is then another one. */
  async function watchContent(): Promise<void> {
    const inode = await stat(content).then(({ ino }) => ino, () => 0);
    if (inode === watched) return;
    watcher?.close();
    watcher = null;
    watched = inode;
    if (!inode) return;
    try {
      watcher = watch(content, { recursive: true }, (_, name) => {
        if (name) named?.add(name);
        else named = null;
        clearTimeout(timer);
        timer = setTimeout(() => void refresh(), time.pause);
      });
      watcher.on("error", () => (watched = 0));
    } catch (error) {
      say(`Changes show after some seconds, because the folder cannot be watched: ${describe(error)}`);
    }
  }

  /** Answers when there is another version than the one of the page, or after a while. */
  function changes(response: ServerResponse, since: string): void {
    const answer = (): void => {
      listeners.delete(answer);
      clearTimeout(wait);
      const version = current ? versionOf(current) : since;
      const body: Changes = { version, changed: version === since ? [] : changedSince(since) };
      send(response, 200, typeOf("a.json"), JSON.stringify(body));
    };
    const wait = setTimeout(answer, time.hold);
    response.on("close", () => {
      listeners.delete(answer);
      clearTimeout(wait);
    });
    if (current && versionOf(current) !== since) answer();
    else listeners.add(answer);
  }

  /** The paths from the project, as the page knows them. With other templates, the page loads again. */
  function changedSince(since: string): string[] | null {
    const { commit, manifest } = current!.bundle;
    const start = `${commit.slice(0, 12)}-`;
    if (!since.startsWith(start)) return null;
    return drafts.changedSince(since.slice(start.length))?.map((path) => `${manifest.root}/${path}`) ?? null;
  }

  /** A picture of the content, as large as the page needs it. */
  async function media(request: IncomingMessage, response: ServerResponse, path: string, query: URLSearchParams): Promise<void> {
    const root = `${current!.bundle.manifest.root}/`;
    const file = path.startsWith(root) ? join(content, path.slice(root.length)) : null;
    const facts = file ? await stat(file).catch(() => null) : null;
    if (!file || !facts?.isFile()) return send(response, 404, plain, "There is no such picture.");
    const number = (name: string): number | undefined => {
      const value = Math.round(Number(query.get(name)));
      return value > 0 ? Math.min(value, WIDEST) : undefined;
    };
    const [width, height] = [number("w"), number("h")];
    if (/\.(svg|gif)$/i.test(path) || (!width && !height)) return sendFile(request, response, file, facts);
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
    }
    send(response, 200, "image/webp", made);
  }

  async function answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (request.method !== "GET" && request.method !== "HEAD") return send(response, 405, plain, "");
    const url = new URL(request.url ?? "/", "http://preview.invalid");
    const path = inside(decodeURIComponent(url.pathname));
    if (path === null) return send(response, 404, plain, "");
    // Mica and the container ask so whether the preview runs: that makes no page.
    if (request.method === "HEAD" && path === "/") return send(response, current ? 200 : 503, plain, "");
    if (path === CHANGES) return changes(response, url.searchParams.get("since") ?? "");
    const renderer = current;
    if (!renderer) {
      const text = used || newestCommit(volume) || !isSynced(volume) ? "The preview is starting." : NO_TEMPLATES;
      return send(response, 503, html, notice(`${text} This page loads again by itself.`), { refresh: "2" });
    }
    if (path.startsWith(MEDIA)) return media(request, response, path.slice(MEDIA.length), url.searchParams);
    if (extname(path)) {
      for (const bundle of [renderer.bundle, before]) {
        const file = bundle && join(bundle.folder, "client", path);
        const facts = file ? await stat(file).catch(() => null) : null;
        if (file && facts?.isFile()) return sendFile(request, response, file, facts);
      }
    }
    let page: Page;
    try {
      page = await renderer.page(url.pathname);
      if (page.status === 404 && !extname(path)) {
        const own = await renderer.page("/404").catch(() => null);
        page = own?.text ? { ...own, status: 404 } : { ...page, text: notice("The website has no page at this address.") };
      }
      if (renderer === current) prepare();
    } catch (error) {
      return send(response, 500, html, notice("The website cannot show this page.", describe(error)) + waitForChange(versionOf(renderer)));
    }
    const isPage = page.type.startsWith("text/html");
    const type = /^text/.test(page.type) && !page.type.includes("charset") ? `${page.type}; charset=utf-8` : page.type;
    const marks = `${VERSION}="${versionOf(renderer)}" ${EDITORS}="${escape(editors.join(","))}"`;
    const body = page.base64 ? Buffer.from(page.base64, "base64") : isPage ? page.text.replace(/<html/i, `<html ${marks}`) : page.text;
    // A page can use this address and the hosts that the website names, and nothing else.
    const rules = `default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob: ${renderer.bundle.manifest.hosts.join(" ")}; form-action 'none'`;
    send(response, page.status, type, body, isPage ? { "content-security-policy": rules } : {});
  }

  sharp.cache(false);
  const server = createServer((request, response) => {
    answer(request, response).catch((error: unknown) => {
      if (response.headersSent) return response.destroy();
      send(response, error instanceof URIError ? 400 : 500, plain, "");
      if (!(error instanceof URIError)) say(describe(error));
    });
  });
  await new Promise<void>((done) => server.listen(port, "0.0.0.0", done));

  const look = async (): Promise<void> => {
    await watchContent();
    named = null;
    await refresh();
  };
  void look();
  const looks = setInterval(() => void look(), time.look);

  return {
    port: (server.address() as AddressInfo).port,
    async close() {
      isClosed = true;
      clearInterval(looks);
      clearTimeout(timer);
      clearTimeout(spareTimer);
      watcher?.close();
      const isFree = new Promise((done) => server.close(done));
      server.closeAllConnections();
      await isFree;
      const all = [current, await spare?.catch(() => null)];
      await Promise.all(all.map((one) => one?.worker.terminate()));
    },
  };
}

const escape = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const notice = (text: string, detail = ""): string =>
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{font:16px system-ui;margin:20vh 2rem;color:#666}pre{white-space:pre-wrap;font-size:13px}</style><p>${escape(text)}</p>${detail && `<pre>${escape(detail)}</pre>`}`;

/** A page with an error has no script of the website: it loads again after the next change, which can repair it. */
const waitForChange = (version: string): string =>
  `<script>const next=()=>fetch("${CHANGES}?since=${version}").then((r)=>r.json()).then((now)=>now.version==="${version}"?next():location.reload()).catch(()=>setTimeout(next,5000));next()</script>`;
