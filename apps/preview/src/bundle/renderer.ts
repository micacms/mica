/** The server's side of a thread (`worker.ts`). */

import { Worker } from "node:worker_threads";

import type { Manifest, Page } from "@micacms/astro/app-preview/contract";

import { isText, type Drafts } from "./drafts.js";
import type { Answer, Task, WorkerData } from "./worker.js";

/** The templates of one bundle on the volume. */
export interface Bundle {
  commit: string;
  folder: string;
  manifest: Manifest;
}

/** The pictures that templates made, for the next thread too. */
export interface Pictures {
  get(key: string): Buffer | null;
  set(key: string, bytes: Buffer): void;
}

export interface RendererOptions {
  pictures: Pictures;
  say(text: string): void;
  /** How long a thread can take without a sign of life: at its start, and while somebody waits for a page. In milliseconds. */
  startLimit: number;
  pageLimit: number;
}

/** So many pages stay in memory: the page that is open asks for the same HTML again. */
const KEPT = 50;

/** Waits until a thread has the content. False when it cannot take a change. */
function readiness(worker: Worker, { say, startLimit }: RendererOptions): Promise<boolean> {
  return new Promise<boolean>((done, fail) => {
    const stop = (error?: Error): void => {
      clearTimeout(limit);
      worker.off("message", hear).off("error", stop).off("exit", gone);
      if (error) fail(error);
    };
    const hear = (answer: Answer): void => {
      if (!("ready" in answer)) return;
      stop();
      for (const problem of answer.problems) say(problem);
      done(answer.ready);
    };
    const gone = (): void => stop(new Error("The templates stopped while they started."));
    const limit = setTimeout(() => {
      stop(new Error(`The templates did not start within ${startLimit / 1000} s.`));
      void worker.terminate();
    }, startLimit);
    worker.on("message", hear).on("error", stop).on("exit", gone);
  });
}

/** One thread with the content of one version. */
export class Renderer {
  readonly #pages = new Map<string, Promise<Page>>();
  readonly #waiting = new Map<number, { done: (page: Page) => void; fail: (error: Error) => void }>();
  #next = 0;
  #isOld = false;
  #isGone = false;
  #isWarming = false;
  #began = 0;
  #limit: ReturnType<typeof setTimeout> | undefined;
  /** Why the thread ended, for the pages that wait. */
  #reason = "The preview starts again. Load the page again.";

  private constructor(
    readonly worker: Worker,
    readonly bundle: Bundle,
    /** The version of the content (`Drafts`). */
    public content: string,
    /** The files at the start. */
    readonly files: ReadonlySet<string>,
    readonly options: RendererOptions,
  ) {
    worker.on("message", (answer: Answer) => this.#hear(answer));
    worker.on("error", (error) => options.say(`The templates stopped: ${error instanceof Error ? error.message : String(error)}`));
    worker.on("exit", () => {
      this.#isGone = true;
      this.#isWarming = false;
      clearTimeout(this.#limit);
      for (const { fail } of this.#waiting.values()) fail(new Error(this.#reason));
      this.#waiting.clear();
    });
  }

  static async start(drafts: Drafts, bundle: Bundle, options: RendererOptions): Promise<Renderer> {
    const { version, list } = drafts;
    const workerData: WorkerData = { bundle: bundle.folder, content: drafts.root, manifest: bundle.manifest, list, sizes: drafts.sizes };
    // None of this process's settings: the templates run in there.
    const worker = new Worker(new URL("./worker.js", import.meta.url), { workerData, env: { NODE_ENV: "production" } });
    await readiness(worker, options);
    return new Renderer(worker, bundle, version, new Set(list), options);
  }

  /** Brings one that has made no page yet to the content of now. False when it cannot: a new one must start. */
  async take(drafts: Drafts): Promise<boolean> {
    const changed = drafts.changedSince(this.content);
    // A file that came or went can change more than its own entry, such as a photo.
    if (this.#isGone || !changed?.every((path) => isText(path) && drafts.has(path) && this.files.has(path))) return false;
    const { version } = drafts;
    this.#tell({ changed });
    if (!(await readiness(this.worker, this.options))) return false;
    this.content = version;
    return true;
  }

  page(path: string): Promise<Page> {
    const known = this.#pages.get(path);
    if (known) return known;
    const made = this.#isGone
      ? Promise.reject<Page>(new Error(this.#reason))
      : new Promise<Page>((done, fail) => {
          const id = this.#next++;
          this.#waiting.set(id, { done, fail });
          this.#tell({ id, path });
          this.#watch();
        });
    this.#pages.set(path, made);
    // An error can be over the next time.
    made.catch(() => this.#pages.delete(path));
    if (this.#pages.size > KEPT) this.#pages.delete(this.#pages.keys().next().value!);
    return made;
  }

  /** Makes the home page and the lists, for the pictures and what all pages share. */
  warm(): void {
    this.#began = performance.now();
    this.#isWarming = true;
    this.#tell({ warm: true });
    this.#watch();
  }

  get isBusy(): boolean {
    return this.#isWarming || this.#waiting.size > 0;
  }

  /** Resolves when no page is in work. */
  async rest(): Promise<void> {
    await Promise.allSettled(this.#pages.values());
  }

  /** Another one took over: this one ends after its last page. */
  retire(): void {
    this.#isOld = true;
    this.#endWhenDone();
  }

  #tell(task: Task): void {
    this.worker.postMessage(task);
  }

  #hear(answer: Answer): void {
    if ("warm" in answer) {
      if (!answer.warm) return this.#watch();
      this.#isWarming = false;
      this.options.say(`The first pages are ready after ${Math.round(performance.now() - this.#began)} ms.`);
    } else if ("made" in answer) this.options.pictures.set(answer.made, Buffer.from(answer.bytes));
    else if ("picture" in answer) this.#tell({ picture: answer.picture, bytes: this.options.pictures.get(answer.key) });
    else if ("id" in answer) {
      const one = this.#waiting.get(answer.id);
      this.#waiting.delete(answer.id);
      if ("page" in answer) one?.done(answer.page);
      else one?.fail(new Error(answer.error));
      this.#endWhenDone();
    }
    this.#watch();
  }

  /** A template can wait or count forever: without any answer for some time, the thread ends, and the server starts another one. */
  #watch(): void {
    clearTimeout(this.#limit);
    if (!this.isBusy || this.#isGone) return;
    this.#limit = setTimeout(() => {
      this.#reason = `The website did not answer within ${this.options.pageLimit / 1000} s. A template of this page can wait for something, or never end.`;
      this.options.say(this.#reason);
      void this.worker.terminate();
    }, this.options.pageLimit);
  }

  #endWhenDone(): void {
    if (this.#isOld && this.#waiting.size === 0) void this.worker.terminate();
  }
}
