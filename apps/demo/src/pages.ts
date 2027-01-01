/** The pages of the website with the drafts: what the preview of a self-hosted Mica does on a server (ADR 61), in this page. */

import { CHANGES, EDITORS, MEDIA, VERSION, type Changes, type Manifest, type Page } from "@micacms/astro/app-preview/contract";

import { isText, textOf, type Memory } from "./memory.ts";
import type { Answered, Start, Task, Told } from "./protocol.ts";
import { SITE } from "./protocol.ts";

/** A save changes several files. In milliseconds. */
const PAUSE = 30;
/** How long an open page waits for a change before it asks again. */
const HOLD = 20_000;

const encoder = new TextEncoder();
const answer = (status: number, type: string, body: string | Uint8Array, headers: Record<string, string> = {}): Answered => ({
  status,
  headers: Object.entries({ "content-type": type, "cache-control": "no-store", ...headers }),
  body: (typeof body === "string" ? encoder.encode(body) : body.slice()).buffer as ArrayBuffer,
});

/** One worker with one state of the content. */
class Renderer {
  readonly #worker = new Worker(new URL("./renderer.ts", import.meta.url), { type: "module" });
  readonly #waiting = new Map<number, { done(page: Page): void; fail(error: Error): void }>();
  #count = 0;
  readonly ready: Promise<void>;

  constructor(start: Start) {
    this.ready = new Promise((done, fail) => {
      this.#worker.addEventListener("error", ({ message }) => fail(new Error(message || "The templates do not start.")));
      this.#worker.addEventListener("message", ({ data }: MessageEvent<Told>) => {
        if ("ready" in data) return done();
        if ("failed" in data) return fail(new Error(data.failed));
        const asked = this.#waiting.get(data.id);
        this.#waiting.delete(data.id);
        if ("page" in data) asked?.done(data.page);
        else asked?.fail(new Error(data.error));
      });
    });
    this.#tell({ start });
  }
  #tell(task: Task): void {
    this.#worker.postMessage(task);
  }
  page(path: string): Promise<Page> {
    return new Promise((done, fail) => {
      this.#waiting.set(++this.#count, { done, fail });
      this.#tell({ id: this.#count, path });
    });
  }
  /** Ends after the pages that somebody waits for. */
  retire(): void {
    if (this.#waiting.size === 0) return this.#worker.terminate();
    setTimeout(() => this.retire(), 200);
  }
}

export class Pages {
  #version = 0;
  #changes: string[][] = [];
  #current!: Promise<Renderer>;
  #next: ReturnType<typeof setTimeout> | undefined;
  #changed = new Set<string>();
  #listeners = new Set<() => void>();

  constructor(
    readonly memory: Memory,
    readonly manifest: Manifest,
    readonly others: string,
  ) {
    this.#current = this.#start();
  }

  get ready(): Promise<unknown> {
    return this.#current;
  }

  async #start(): Promise<Renderer> {
    const files = [...this.memory.now].filter(([path]) => !/\.mica-\d+-\d+$/.test(path)).sort(([a], [b]) => (a < b ? -1 : 1));
    const texts = files.filter(([path]) => isText(path));
    const renderer = new Renderer({
      entry: this.manifest.entry,
      root: this.manifest.root,
      content: {
        files: Object.fromEntries(texts.map(([path, file]) => [path, textOf(file)!])),
        list: files.map(([path]) => path),
        sizes: Object.fromEntries(files.flatMap(([path, { dimensions }]) => (dimensions ? [[path, dimensions]] : []))),
        others: this.others,
        tolerant: true,
      },
      media: Object.fromEntries(files.flatMap(([path, { data }]) => (isText(path) ? [] : [[path, data]]))),
    });
    await renderer.ready;
    return renderer;
  }

  /** The content changed: the next page comes from a new renderer. */
  change(paths: string[]): void {
    for (const path of paths) this.#changed.add(path);
    clearTimeout(this.#next);
    this.#next = setTimeout(() => {
      const changed = [...this.#changed].map((path) => `${this.manifest.root}/${path}`);
      this.#changed.clear();
      const before = this.#current;
      const next = this.#start();
      next.then(
        () => {
          this.#current = next;
          this.#version++;
          this.#changes.push(changed);
          for (const listener of [...this.#listeners]) listener();
          void before.then((old) => old.retire());
        },
        (error: unknown) => console.warn("The preview keeps the pages before this change.", error),
      );
    }, PAUSE);
  }

  /** Answers an open page when there is another version than the one that it has, or after a while. */
  #follow(since: number): Promise<Answered> {
    return new Promise((done) => {
      const tell = (): void => {
        this.#listeners.delete(tell);
        clearTimeout(wait);
        const body: Changes = { version: String(this.#version), changed: [...new Set(this.#changes.slice(since).flat())] };
        done(answer(200, "application/json", JSON.stringify(body)));
      };
      const wait = setTimeout(tell, HOLD);
      if (since !== this.#version) tell();
      else this.#listeners.add(tell);
    });
  }

  #media(path: string): Answered {
    const file = this.memory.now.get(path);
    if (!file) return answer(404, "text/plain", "There is no such picture.");
    return typeof file.data === "string" ? { file: file.data } : answer(200, "", file.data);
  }

  async answer(url: URL): Promise<Answered> {
    if (url.pathname === CHANGES) return this.#follow(Number(url.searchParams.get("since")));
    if (url.pathname.startsWith(MEDIA)) return this.#media(decodeURIComponent(url.pathname).slice(`${MEDIA}${this.manifest.root}/`.length));
    const path = url.pathname.startsWith(`${SITE}/`) ? url.pathname.slice(SITE.length) : url.pathname;
    const renderer = await this.#current;
    const version = this.#version;
    try {
      let page = await renderer.page(path);
      if (page.status === 404) page = { ...(await renderer.page("/404")), status: 404 };
      if (page.base64) return answer(page.status, page.type, Uint8Array.from(atob(page.base64), (letter) => letter.charCodeAt(0)));
      if (!page.type.startsWith("text/html")) return answer(page.status, `${page.type}; charset=utf-8`, page.text);
      // What the script of the page needs to follow the content, and to talk to the editor around it.
      const marks = `${VERSION}="${version}" ${EDITORS}="${location.origin}"`;
      return answer(page.status, "text/html; charset=utf-8", page.text.replace(/<html/i, `<html ${marks}`));
    } catch (error) {
      return answer(500, "text/plain; charset=utf-8", `The website cannot show this page.\n${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
