/**
 * What a loader does beyond reading: publish the model, and reload in dev.
 *
 * Both used to be an Astro integration. They are here instead because this is
 * the moment the project root, the model and the watcher are all in hand — and
 * because it leaves `astro.config` with no Mica in it, which is what lets a
 * project mix Mica collections with ordinary Astro ones.
 *
 * Driven through a hand-built context, the way Astro drives a loader.
 */

import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, it } from "node:test";

import {
  collection,
  createManifest,
  defineSite,
  MANIFEST_PATH,
  parseReferenceIndex,
  referenceIndexPath,
  referenceSet,
  singleton,
  id,
  richText,
  text,
} from "@micacms/core/internal";

import { devServerMarkerPath } from "@micacms/core/node";

import { missingSingleton } from "../src/helpers.js";
import { announceDevServer, devServerAddress, MARKER_CHECK_MS } from "../src/dev-server.js";
import { micaPreview } from "../src/preview/index.js";
import { micaCollections, type LoaderContext } from "../src/index.js";

// Outside CI, the loader writes the model; in CI, it only checks it. These tests write it, except where one says CI.
delete process.env["CI"];

const site = defineSite({
  root: "./content",
  collections: {
    projects: collection({ label: "Projects", fields: { title: text(), id: id() } }),
    team: collection({ label: "Team", fields: { name: text(), id: id({ from: "name" }) } }),
  },
  singletons: {
    theme: singleton({ label: "Theme", fields: { primaryColor: text() } }),
  },
});

/** A chokidar stand-in: the three events Astro's watcher emits. */
function createWatcher() {
  const emitter = new EventEmitter();
  const added: string[] = [];

  return {
    added,
    watcher: {
      add: (path: string) => void added.push(path),
      on: (event: string, handler: (path: string) => void) => void emitter.on(event, handler),
    },
    emit: (event: "add" | "change" | "unlink", path: string) => emitter.emit(event, path),
  };
}

function createContext(projectRoot: string, watcher?: ReturnType<typeof createWatcher>) {
  const entries = new Map<string, Record<string, unknown>>();
  const logs: string[] = [];
  const loads: number[] = [];
  /** The ID of each entry that `parseData` got, in order. */
  const parsed: string[] = [];

  const context: LoaderContext & { entries: typeof entries; logs: string[]; loads: number[]; parsed: string[] } = {
    entries,
    logs,
    loads,
    parsed,
    config: { root: pathToFileURL(projectRoot + sep) },
    watcher: watcher?.watcher,
    store: {
      clear: () => entries.clear(),
      set: ({ id, data }) => {
        entries.set(id, data);
        loads.push(Date.now());
        return true;
      },
      keys: () => [...entries.keys()],
      delete: (id) => void entries.delete(id),
    },
    logger: {
      info: (m) => logs.push(`info: ${m}`),
      warn: (m) => logs.push(`warn: ${m}`),
      error: (m) => logs.push(`error: ${m}`),
      debug: (m) => logs.push(`debug: ${m}`),
    },
    meta: { get: () => undefined, set: () => {} },
    parseData: async ({ id, data }) => (parsed.push(id), data),
    generateDigest: () => "digest",
  };

  return context;
}

/** A project directory with one entry per collection. */
async function project(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "mica-dev-"));
  await writeEntry(dir, "projects/haus-a/index.json", { title: "Haus A", id: "haus-a" });
  await writeEntry(dir, "team/anna/index.json", { name: "Anna", id: "anna" });
  return dir;
}

async function writeEntry(dir: string, path: string, data: unknown): Promise<void> {
  const target = join(dir, "content", path);
  await rm(target, { force: true });
  const { mkdir } = await import("node:fs/promises");
  await mkdir(join(target, ".."), { recursive: true });
  await writeFile(target, JSON.stringify(data), "utf8");
}

async function waitFor(condition: () => boolean, what: string, timeoutMs = 2000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > deadline) assert.fail(`timed out waiting for ${what}`);
    await new Promise((done) => setTimeout(done, 5));
  }
}

/* ------------------------------------------------------------------ */

describe("publishing the model", () => {
  it("in CI, fails when the committed model is not the one in the code, and writes nothing", async () => {
    const dir = await project();
    process.env["CI"] = "true";
    try {
      await assert.rejects(micaCollections(site).projects.loader.load(createContext(dir)), /is not the one in the code/);
      await assert.rejects(stat(join(dir, "content", MANIFEST_PATH)));

      delete process.env["CI"];
      await micaCollections(site).projects.loader.load(createContext(dir));
      process.env["CI"] = "true";
      await micaCollections(site).projects.loader.load(createContext(dir));
    } finally {
      delete process.env["CI"];
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("writes it into the content root, where the repository carries it to Mica", async () => {
    const dir = await project();

    try {
      const collections = micaCollections(site);
      await collections.projects.loader.load(createContext(dir));

      const written: unknown = JSON.parse(
        await readFile(join(dir, "content", MANIFEST_PATH), "utf8"),
      );
      assert.deepEqual(
        written,
        JSON.parse(JSON.stringify(createManifest(site, "@micacms/astro"))),
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("writes it once, however many collections load", async () => {
    const dir = await project();

    try {
      const collections = micaCollections(site);
      const context = createContext(dir);

      await collections.projects.loader.load(context);
      await collections.team.loader.load(context);
      await collections.theme.loader.load(context);

      assert.equal(
        context.logs.filter((line) => line.includes("Wrote the content model")).length,
        1,
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("leaves an identical file alone, so a dev server does not reload for nothing", async () => {
    const dir = await project();

    try {
      await micaCollections(site).projects.loader.load(createContext(dir));
      const first = await stat(join(dir, "content", MANIFEST_PATH));

      await new Promise((done) => setTimeout(done, 10));
      await micaCollections(site).projects.loader.load(createContext(dir));
      const second = await stat(join(dir, "content", MANIFEST_PATH));

      assert.equal(second.mtimeMs, first.mtimeMs, "the model did not change, so nothing was written");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("can be turned off for a project that is not edited through Mica", async () => {
    const dir = await project();

    try {
      const collections = micaCollections(site, { publishModel: false });
      await collections.projects.loader.load(createContext(dir));

      await assert.rejects(() => readFile(join(dir, "content", MANIFEST_PATH), "utf8"));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("does not fail a build over a content root it cannot write to", async () => {
    /**
     * A *file* standing where the project root should be. Every `mkdir` below
     * it fails with ENOTDIR — on every platform, and for every user including
     * root in a container, which is what a permission bit cannot promise.
     *
     * It used to be `/proc/nonexistent`, which is unwritable on Linux and
     * absent on macOS. On Linux it is worse than unwritable: `mkdir` with
     * `recursive: true` never settles there, so this test hung the suite on
     * CI and passed at home.
     */
    const dir = await mkdtemp(join(tmpdir(), "mica-dev-"));

    try {
      const file = join(dir, "not-a-directory");
      await writeFile(file, "", "utf8");

      const context = createContext(file);
      const collections = micaCollections(site);

      // The read fails too, and that one is fatal — but the model must have
      // warned rather than thrown before it got there.
      await collections.projects.loader.load(context).catch(() => {});

      assert.ok(context.logs.some((line) => line.startsWith("warn:")));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("a draft that is not valid yet", () => {
  const refuseHausB = (context: ReturnType<typeof createContext>) => {
    context.parseData = async ({ id, data }) => {
      if (id === "haus-b") throw new Error("title: Title is required.");
      return data;
    };
  };

  it("is left out with a warning in dev, and the rest of the collection loads", async () => {
    const dir = await project();
    await writeEntry(dir, "projects/haus-b/index.json", { id: "haus-b" });
    try {
      const context = createContext(dir, createWatcher());
      refuseHausB(context);
      await micaCollections(site).projects.loader.load(context);

      assert.deepEqual([...context.entries.keys()], ["haus-a"]);
      assert.ok(context.logs.some((line) => line.startsWith('warn: Left out "projects/haus-b" until it is valid')));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("gives the reason to a page that needs the singleton, until the draft is valid", async () => {
    const dir = await project();
    try {
      const context = createContext(dir, createWatcher());
      const { theme } = micaCollections(site);
      await theme.loader.load(context);
      assert.match(missingSingleton(site, "theme"), /"Theme" has no content yet/);

      await writeEntry(dir, "theme/index.json", { primaryColor: "" });
      const parse = context.parseData;
      context.parseData = async () => assert.fail("primaryColor: Colour is required.");
      await theme.loader.load(context);
      assert.match(missingSingleton(site, "theme"), /"Theme" is not complete yet.*Colour is required/);

      context.parseData = parse;
      await theme.loader.load(context);
      assert.match(missingSingleton(site, "theme"), /has no content yet/);
      assert.equal(context.entries.size, 1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("fails a build", async () => {
    const dir = await project();
    await writeEntry(dir, "projects/haus-b/index.json", { id: "haus-b" });
    try {
      const context = createContext(dir);
      refuseHausB(context);
      await assert.rejects(micaCollections(site).projects.loader.load(context), /Title is required/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("reloading in dev", () => {
  it("reloads its own collection when a file under it changes", async () => {
    const dir = await project();
    const watcher = createWatcher();

    try {
      const collections = micaCollections(site);
      const context = createContext(dir, watcher);
      await collections.projects.loader.load(context);

      assert.deepEqual(watcher.added, [join(dir, "content")]);

      await writeEntry(dir, "projects/haus-b/index.json", { title: "Haus B", id: "haus-b" });
      watcher.emit("add", join(dir, "content", "projects", "haus-b", "index.json"));

      await waitFor(() => context.entries.size === 2, "the reload");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("reads and reloads a content root that is a Git submodule, and writes the model into it", async () => {
    // The loader uses no Git: a submodule is a directory with a `.git` file.
    const dir = await project();
    const bare = await mkdtemp(join(tmpdir(), "mica-content-bare-"));
    const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8" });
    const watcher = createWatcher();

    try {
      git(join(dir, "content"), "init", "-q", "-b", "main");
      git(join(dir, "content"), "add", "-A");
      git(join(dir, "content"), "-c", "user.email=test@example.com", "-c", "user.name=Test", "commit", "-q", "-m", "init");
      git(bare, "clone", "-q", "--bare", join(dir, "content"), ".");
      await rm(join(dir, "content"), { recursive: true, force: true });
      git(dir, "init", "-q", "-b", "main");
      git(dir, "-c", "protocol.file.allow=always", "submodule", "add", "-q", bare, "content");

      const context = createContext(dir, watcher);
      await micaCollections(site).projects.loader.load(context);
      assert.deepEqual([...context.entries.keys()], ["haus-a"]);
      assert.deepEqual(watcher.added, [join(dir, "content")]);
      // The developer commits the model in the content repository.
      assert.match(git(join(dir, "content"), "status", "--porcelain", "-uall"), /\?\? \.mica\/schema\.json/);

      await writeEntry(dir, "projects/haus-b/index.json", { title: "Haus B", id: "haus-b" });
      watcher.emit("add", join(dir, "content", "projects", "haus-b", "index.json"));
      await waitFor(() => context.entries.size === 2, "the reload");
    } finally {
      await rm(dir, { recursive: true, force: true });
      await rm(bare, { recursive: true, force: true });
    }
  });

  it("ignores a change that belongs to another collection", async () => {
    const dir = await project();
    const watcher = createWatcher();

    try {
      const collections = micaCollections(site);
      const context = createContext(dir, watcher);
      await collections.projects.loader.load(context);
      const before = context.loads.length;

      // A project may also have ordinary Astro collections, and Mica's own
      // collections are independent of each other. Neither is any reason to
      // re-read this one.
      watcher.emit("change", join(dir, "content", "team", "anna", "index.json"));
      watcher.emit("change", join(dir, "src", "notes", "one.md"));
      await new Promise((done) => setTimeout(done, 80));

      assert.equal(context.loads.length, before);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("says how to load a changed model, which Astro does not reload by itself", async () => {
    const dir = await project();
    const watcher = createWatcher();

    try {
      const context = createContext(dir, watcher);
      await micaCollections(site).projects.loader.load(context);

      watcher.emit("change", join(dir, "src", "mica.ts"));
      assert.ok(context.logs.some((line) => /^warn: src\/mica\.ts changed\. .*save src\/content\.config\.ts/.test(line)), context.logs.join("\n"));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("ignores the model it wrote itself", async () => {
    const dir = await project();
    const watcher = createWatcher();

    try {
      const context = createContext(dir, watcher);
      await micaCollections(site).projects.loader.load(context);
      const before = context.loads.length;

      watcher.emit("change", join(dir, "content", MANIFEST_PATH));
      await new Promise((done) => setTimeout(done, 80));

      assert.equal(context.loads.length, before, "publishing the model must not loop");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("coalesces the burst of writes that saving one entry produces", async () => {
    const dir = await project();
    const watcher = createWatcher();

    try {
      const collections = micaCollections(site, { debounceMs: 20 });
      const context = createContext(dir, watcher);
      await collections.projects.loader.load(context);
      const before = context.loads.length;

      // One save: the entry, its rich-text sidecar and the collection order.
      watcher.emit("change", join(dir, "content", "projects", "haus-a", "index.json"));
      watcher.emit("change", join(dir, "content", "projects", "haus-a.mdoc"));
      watcher.emit("change", join(dir, "content", "projects", "_order.json"));

      await waitFor(() => context.loads.length > before, "the reload");
      await new Promise((done) => setTimeout(done, 60));

      assert.equal(context.loads.length, before + 1, "one save is one reload, not one per file");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("reads and parses again only the entry that a save changed", async () => {
    const dir = await project();
    await writeEntry(dir, "projects/haus-b/index.json", { title: "Haus B", id: "haus-b" });
    const watcher = createWatcher();

    try {
      const context = createContext(dir, watcher);
      await micaCollections(site, { debounceMs: 5 }).projects.loader.load(context);
      context.parsed.length = 0;

      await writeEntry(dir, "projects/haus-b/index.json", { title: "Haus B, new", id: "haus-b" });
      watcher.emit("change", join(dir, "content", "projects", "haus-b", "index.json"));
      watcher.emit("add", join(dir, "content", "projects", "haus-b", "story.mdoc"));
      await waitFor(() => context.parsed.length > 0, "the reload");
      await new Promise((done) => setTimeout(done, 30));

      assert.deepEqual(context.parsed, ["haus-b"]);
      assert.equal(context.entries.get("haus-b")?.["title"], "Haus B, new");
      assert.deepEqual([...context.entries.keys()].sort(), ["haus-a", "haus-b"]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("gives the entries that a save moved in the order their new position, without parsing them", async () => {
    const sorted = defineSite({
      root: "./content",
      collections: {
        projects: collection({ label: "Projects", defaultSort: { field: "title", direction: "asc" }, fields: { title: text(), id: id() } }),
      },
    });
    const dir = await project();
    await writeEntry(dir, "projects/haus-b/index.json", { title: "Haus B", id: "haus-b" });
    await writeEntry(dir, "projects/haus-c/index.json", { title: "Haus C", id: "haus-c" });
    const watcher = createWatcher();
    const position = (context: ReturnType<typeof createContext>, id: string) =>
      (context.entries.get(id)?.["_mica"] as { position: number }).position;

    try {
      const context = createContext(dir, watcher);
      await micaCollections(sorted, { debounceMs: 5 }).projects.loader.load(context);
      assert.deepEqual(["haus-a", "haus-b", "haus-c"].map((id) => position(context, id)), [0, 1, 2]);
      context.parsed.length = 0;

      // Haus A becomes "Haus D": it goes last, and the other two move up.
      await writeEntry(dir, "projects/haus-a/index.json", { title: "Haus D", id: "haus-a" });
      watcher.emit("change", join(dir, "content", "projects", "haus-a", "index.json"));
      await waitFor(() => position(context, "haus-a") === 2, "the reload");

      assert.deepEqual(context.parsed, ["haus-a"]);
      assert.deepEqual(["haus-b", "haus-c"].map((id) => position(context, id)), [0, 1]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("reads an entry again when an image of its text arrives after it", async () => {
    const withText = defineSite({
      root: "./content",
      collections: { projects: collection({ label: "Projects", fields: { title: text(), id: id(), body: richText() } }) },
    });
    const dir = await project();
    await writeFile(join(dir, "content", "projects", "haus-a", "body.mdoc"), "![A](/media/late.png)\n", "utf8");
    const watcher = createWatcher();
    // A reload clears the store first, so the entry can be absent for a moment.
    const images = (context: ReturnType<typeof createContext>) => (context.entries.get("haus-a")?.["_mica"] as { images: unknown[] } | undefined)?.images ?? [];

    try {
      const context = createContext(dir, watcher);
      await micaCollections(withText, { debounceMs: 5 }).projects.loader.load(context);
      assert.equal(images(context).length, 0);

      await writeEntry(dir, "media/late.png", {});
      watcher.emit("add", join(dir, "content", "media", "late.png"));
      await waitFor(() => images(context).length === 1, "the reload");

      // Nothing is missing now, so another file of the library concerns no entry.
      context.parsed.length = 0;
      watcher.emit("add", join(dir, "content", "media", "other.png"));
      await new Promise((done) => setTimeout(done, 40));
      assert.deepEqual(context.parsed, []);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("ignores the temporary file of a save, whose rename is a change of its own", async () => {
    const dir = await project();
    const watcher = createWatcher();

    try {
      const context = createContext(dir, watcher);
      await micaCollections(site, { debounceMs: 5 }).projects.loader.load(context);
      context.parsed.length = 0;

      watcher.emit("add", join(dir, "content", "projects", "haus-a", "index.json.mica-123-4"));
      watcher.emit("unlink", join(dir, "content", "projects", "haus-a", "index.json.mica-123-4"));
      await new Promise((done) => setTimeout(done, 40));
      assert.deepEqual(context.parsed, []);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("after a burst that it could not read, reads the whole collection at the next change", async () => {
    const dir = await project();
    await writeEntry(dir, "projects/haus-b/index.json", { title: "Haus B", id: "haus-b" });
    const watcher = createWatcher();

    try {
      const context = createContext(dir, watcher);
      await micaCollections(site, { debounceMs: 5 }).projects.loader.load(context);

      // A checkout changes both entries at once, and leaves one of them broken.
      await writeEntry(dir, "projects/haus-a/index.json", { title: "Haus A, new", id: "haus-a" });
      await writeFile(join(dir, "content", "projects", "haus-b", "index.json"), "{ not json", "utf8");
      watcher.emit("change", join(dir, "content", "projects", "haus-a", "index.json"));
      watcher.emit("change", join(dir, "content", "projects", "haus-b", "index.json"));
      await waitFor(() => context.logs.some((line) => line.startsWith("error: Could not reload content")), "the error");

      // The fix touches haus-b only, and haus-a gets its new title too.
      await writeEntry(dir, "projects/haus-b/index.json", { title: "Haus B", id: "haus-b" });
      watcher.emit("change", join(dir, "content", "projects", "haus-b", "index.json"));
      await waitFor(() => context.entries.get("haus-a")?.["title"] === "Haus A, new", "the full reload");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("reads the whole collection again when an entry is deleted", async () => {
    const dir = await project();
    await writeEntry(dir, "projects/haus-b/index.json", { title: "Haus B", id: "haus-b" });
    const watcher = createWatcher();

    try {
      const context = createContext(dir, watcher);
      await micaCollections(site, { debounceMs: 5 }).projects.loader.load(context);

      await rm(join(dir, "content", "projects", "haus-b"), { recursive: true });
      watcher.emit("unlink", join(dir, "content", "projects", "haus-b", "index.json"));
      await waitFor(() => context.entries.size === 1, "the reload");
      assert.deepEqual([...context.entries.keys()], ["haus-a"]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("survives content that fails its own schema", async () => {
    const dir = await project();
    const watcher = createWatcher();

    try {
      const context = createContext(dir, watcher);
      let failNext = false;
      context.parseData = async ({ data }) => {
        if (failNext) throw new Error("Title is required.");
        return data;
      };

      await micaCollections(site).projects.loader.load(context);

      failNext = true;
      watcher.emit("change", join(dir, "content", "projects", "haus-a", "index.json"));
      await waitFor(() => context.logs.some((l) => l.startsWith('warn: Left out "projects/haus-a"')), "the warning");
      assert.equal(context.entries.size, 0);

      // The dev server has to stay up: the next save is very likely the fix.
      failNext = false;
      const before = context.loads.length;
      watcher.emit("change", join(dir, "content", "projects", "haus-a", "index.json"));
      await waitFor(() => context.loads.length > before, "the next attempt");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("registers one watcher, however many times the loader runs", async () => {
    const dir = await project();
    const watcher = createWatcher();

    try {
      const collections = micaCollections(site);
      const context = createContext(dir, watcher);

      await collections.projects.loader.load(context);
      await collections.projects.loader.load(context);

      assert.deepEqual(watcher.added, [join(dir, "content")]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("does nothing in a build, where there is no watcher", async () => {
    const dir = await project();

    try {
      const context = createContext(dir);
      await micaCollections(site).projects.loader.load(context);

      assert.equal(context.watcher, undefined);
      assert.equal(context.entries.size, 1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("the dev server's marker, for the local editor's Preview", () => {
  it("is written in astro dev only, with the address from the config, outside the repository", async () => {
    const dir = await project();
    const marker = devServerMarkerPath(join(dir, "content"));
    try {
      await micaCollections(site).projects.loader.load(createContext(dir));
      await assert.rejects(stat(marker), "a build has no watcher, so no marker");

      const context = createContext(dir, createWatcher());
      context.config = { ...context.config!, server: { port: 4400 }, base: "/blog/" };
      await micaCollections(site).projects.loader.load(context);
      assert.deepEqual(JSON.parse(await readFile(marker, "utf8")), { pid: process.pid, address: "http://localhost:4400/blog", confirmed: false });
      assert.equal(marker.startsWith(join(dir, "content")), false);
    } finally {
      await rm(marker, { force: true });
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("names the default port without a config", () => {
    assert.equal(devServerAddress(undefined), "http://localhost:4321");
  });

  /** The state that the loader and micaPreview() share in a process; each test starts without it. */
  const resetState = () => delete (globalThis as Record<symbol, unknown>)[Symbol.for("@micacms/astro/dev-server")];

  /** micaPreview()'s hook, as Astro calls it when the server listens. */
  const serverStart = (port: number) => {
    const hook = micaPreview().hooks["astro:server:start"] as unknown as (options: { address: { port: number }; logger: { warn(message: string): void } }) => void;
    hook({ address: { port }, logger: { warn: () => {} } });
  };

  it("gets the port that the server listens on from micaPreview(), before or after the loader, and only then is confirmed", async () => {
    const dir = await project();
    const marker = devServerMarkerPath(join(dir, "content"));
    const config = { server: { port: 4321 }, base: "/blog/" };
    try {
      resetState();
      announceDevServer(join(dir, "content"), config);
      assert.deepEqual(JSON.parse(await readFile(marker, "utf8")), { pid: process.pid, address: "http://localhost:4321/blog", confirmed: false });
      serverStart(4322);
      assert.deepEqual(JSON.parse(await readFile(marker, "utf8")), { pid: process.pid, address: "http://localhost:4322/blog", confirmed: true });

      resetState();
      serverStart(4323);
      announceDevServer(join(dir, "content"), config);
      assert.deepEqual(JSON.parse(await readFile(marker, "utf8")), { pid: process.pid, address: "http://localhost:4323/blog", confirmed: true });
    } finally {
      resetState();
      await rm(marker, { force: true });
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("is written again when another dev server deleted it or ended, and stays when the other one runs", async (t) => {
    t.mock.timers.enable({ apis: ["setInterval"] });
    const dir = await project();
    const marker = devServerMarkerPath(join(dir, "content"));
    const owner = async () => (JSON.parse(await readFile(marker, "utf8")) as { pid: number }).pid;
    try {
      resetState();
      const remove = announceDevServer(join(dir, "content"), undefined);

      // The other dev server of this content root stopped, and deleted the marker that it had written.
      await rm(marker);
      t.mock.timers.tick(MARKER_CHECK_MS);
      assert.equal(await owner(), process.pid);

      // Another dev server that runs keeps its marker: no taking turns.
      await writeFile(marker, JSON.stringify({ pid: process.ppid, address: "http://localhost:4322" }));
      t.mock.timers.tick(MARKER_CHECK_MS);
      assert.equal(await owner(), process.ppid);

      const ended = spawnSync(process.execPath, ["-e", ""]).pid!;
      await writeFile(marker, JSON.stringify({ pid: ended, address: "http://localhost:4322" }));
      t.mock.timers.tick(MARKER_CHECK_MS);
      assert.equal(await owner(), process.pid);

      // After its own stop, nothing writes it again.
      remove();
      t.mock.timers.tick(MARKER_CHECK_MS);
      await assert.rejects(stat(marker));
    } finally {
      resetState();
      await rm(marker, { force: true });
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("is deleted only while it is this process's: another dev server can have written it since", async () => {
    const dir = await project();
    const marker = devServerMarkerPath(join(dir, "content"));
    try {
      resetState();
      const remove = announceDevServer(join(dir, "content"), undefined);
      await writeFile(marker, JSON.stringify({ pid: process.pid + 1, address: "http://localhost:4322" }));
      remove();
      assert.equal(JSON.parse(await readFile(marker, "utf8")).pid, process.pid + 1);

      announceDevServer(join(dir, "content"), undefined)();
      await assert.rejects(stat(marker));
    } finally {
      resetState();
      await rm(marker, { force: true });
      await rm(dir, { recursive: true, force: true });
    }
  });

  /** A dev server in a child process that writes its marker; `before` runs first, as another library of the dev server. */
  async function ctrlC(before: string) {
    const dir = await project();
    const content = join(dir, "content");
    const marker = devServerMarkerPath(content);
    const script = join(dir, "dev-server.mjs");
    await writeFile(
      script,
      `${before}
import(${JSON.stringify(pathToFileURL(join(import.meta.dirname, "../src/dev-server.ts")).href)}).then(({ announceDevServer }) => {
  announceDevServer(${JSON.stringify(content)}, undefined);
  process.stdout.write("ready\\n");
});
setInterval(() => {}, 1000);
`,
    );
    try {
      const child = spawn(process.execPath, ["--import", import.meta.resolve("tsx"), script], { stdio: ["ignore", "pipe", "inherit"] });
      await new Promise<void>((resolve) => child.stdout.once("data", () => resolve()));
      assert.equal(JSON.parse(await readFile(marker, "utf8")).pid, child.pid);
      // A process that the signal does not end must fail the test, not hang it.
      const ended = new Promise<NodeJS.Signals | "still running" | null>((resolve) => {
        const timer = setTimeout(() => {
          child.kill("SIGKILL");
          resolve("still running");
        }, 5000);
        child.once("exit", (_, signal) => {
          clearTimeout(timer);
          resolve(signal);
        });
      });
      child.kill("SIGINT");
      const signal = await ended;
      return { signal, markerLeft: await stat(marker).then(() => true, () => false) };
    } finally {
      await rm(marker, { force: true });
      await rm(dir, { recursive: true, force: true });
    }
  }

  it("is deleted on Ctrl+C, which neither Astro nor Vite handles, and the process still ends by the signal", async () => {
    assert.deepEqual(await ctrlC(""), { signal: "SIGINT", markerLeft: false });
  });

  it("does not keep a dev server alive whose terminal library also waits for SIGINT, as signal-exit does", async () => {
    // signal-exit ends the process only when no other listener is left: it removes its own, then raises the signal again.
    const signalExit = `const onSigint = () => { if (process.listeners("SIGINT").length === 1) { process.off("SIGINT", onSigint); process.kill(process.pid, "SIGINT"); } };
process.on("SIGINT", onSigint);`;
    assert.deepEqual(await ctrlC(signalExit), { signal: "SIGINT", markerLeft: false });
  });
});

describe("reference sets in a load (#280)", () => {
  it("write their index beside the model when the collections load", async () => {
    const dir = await project();
    try {
      await writeFile(join(dir, "places.csv"), "id,name\ntoedi,Tödi\n");
      const withPlaces = defineSite({ ...site, references: { places: referenceSet({ label: "Places", file: "places.csv", id: "id", title: "name" }) } });
      await micaCollections(withPlaces).projects.loader.load(createContext(dir));
      assert.deepEqual(parseReferenceIndex(await readFile(join(dir, "content", referenceIndexPath("places")), "utf8")), [{ id: "toedi", title: "Tödi" }]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
