import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";

import { block, blocks, collection, createManifest, defineSite, MANIFEST_PATH, media, PROTOCOL_VERSION, referenceIndexPath, referenceSet, relation, richText, serializeReferenceIndex, singleton, id, text, type Site } from "@micacms/core/internal";
import { contentFiles, createApp, createLogger, createRuntimeContext, MODEL_UNREADABLE, type Env, type OwnerPolicy, type RuntimeContext } from "@micacms/runtime";
import type { MiddlewareHandler } from "hono";

import { describeModel, mcpRoutes, SCOPES, type McpRoutesOptions } from "../src/index.js";

const ORIGIN = "http://localhost:6422";
const VERSION = "2026-07-28";

/** A real 1×1 PNG. */
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

const site = defineSite({
  collections: {
    posts: collection({
      label: "Posts",
      fields: {
        title: text({ label: "Title", required: true, maxLength: 20 }),
        id: id({ from: "title" }),
        body: richText(),
        cover: media({ accept: "image" }),
      },
    }),
  },
  singletons: {
    settings: singleton({ label: "Website", fields: { siteName: text() } }),
  },
  references: { places: referenceSet({ label: "Places", file: "src/data/places.json" }) },
  blocks: { quote: block({ label: "Quote", fields: { text: text() } }) },
});

interface Harness {
  ctx: RuntimeContext;
  root: string;
  rpc(method: string, params?: Record<string, unknown>, headers?: Record<string, string>): Promise<Response>;
  /** A tool's result: its JSON, or its error text. */
  call(name: string, args?: Record<string, unknown>): Promise<{ error: boolean; value: any }>;
  close(): void;
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}

/** Commits and sends nothing anywhere: the developer's policy is the local editor's. */
const commitOnly: OwnerPolicy = {
  owner: "developer",
  publishAvailability: () => ({ enabled: true }),
  prepare: async () => {},
  commitAuthor: () => undefined,
  push: async (_tree, revision) => ({ state: "published", revision }),
};

function harness(options: Partial<McpRoutesOptions> = {}, model: Site = site): Harness {
  const root = mkdtempSync(join(tmpdir(), "mica-mcp-test-"));
  git(root, "init", "-q", "-b", "main");
  git(root, "config", "user.email", "test@example.com");
  git(root, "config", "user.name", "Test");
  writeFileSync(join(root, "README.md"), "test\n");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "init");

  const ctx = createRuntimeContext({
    config: {
      MICA_LOG_LEVEL: "silent",
      HOST: "127.0.0.1",
      PORT: 6422,
      MICA_PUBLIC_URL: ORIGIN,
      MICA_CONTENT_ROOT: root,
      MICA_MAX_UPLOAD_BYTES: 1024 * 1024,
      MICA_TRUST_PROXY: false,
      MICA_MCP_PUBLISH: false,
      isLoopback: true,
      contentRoot: root,
      adminOrigins: [],
    },
    model,
    readOnly: new Map(),
    files: contentFiles({ root }),
    logger: createLogger({ level: "silent", pretty: false }),
    policy: commitOnly,
  });
  const app = createApp(ctx, { routes: [mcpRoutes(ctx, { publish: false, localFiles: false, ...options })] });

  let id = 0;
  const rpc: Harness["rpc"] = async (method, params = {}, headers = {}) =>
    app.request(`${ORIGIN}/mcp`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": VERSION,
        "mcp-method": method,
        ...(typeof params["name"] === "string" ? { "mcp-name": params["name"] } : {}),
        ...headers,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: ++id,
        method,
        params: {
          ...params,
          _meta: {
            "io.modelcontextprotocol/protocolVersion": VERSION,
            "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" },
            "io.modelcontextprotocol/clientCapabilities": {},
          },
        },
      }),
    });

  return {
    ctx,
    root,
    rpc,
    async call(name, args = {}) {
      const response = await rpc("tools/call", { name, arguments: args });
      assert.equal(response.status, 200, await response.clone().text());
      const body = (await response.json()) as { result: { isError?: boolean; content: Array<{ text: string }> } };
      const text = body.result.content[0]!.text;
      const error = body.result.isError === true;
      return { error, value: error ? text : JSON.parse(text) };
    },
    close: () => rmSync(root, { recursive: true, force: true }),
  };
}

async function toolNames(h: Harness): Promise<string[]> {
  const body = (await (await h.rpc("tools/list")).json()) as { result: { tools: Array<{ name: string }> } };
  return body.result.tools.map((tool) => tool.name);
}

describe("the MCP tools", () => {
  let h: Harness;
  before(() => {
    h = harness();
  });
  after(() => h.close());

  it("offers no publish unless it is allowed", async () => {
    const names = await toolNames(h);
    assert.ok(names.includes("save_entry"));
    assert.ok(!names.includes("publish"));
  });

  it("describes the model with the value formats", async () => {
    const { value } = await h.call("describe_model");
    assert.deepEqual(Object.keys(value.collections), ["posts"]);
    assert.equal(value.collections.posts.fields.title.kind, "text");
    assert.equal(value.blocks.quote.fields.text.kind, "text");
    assert.match(value.valueFormats.richText, /Markdoc/);
  });

  it("marks a block that this build cannot write", () => {
    const model = describeModel(site, new Map([["blocks.quote", "A newer version wrote it."]]));
    assert.equal((model.blocks["quote"] as { readOnly?: string }).readOnly, "A newer version wrote it.");
  });

  it("gives each block one time, also when a field uses it", () => {
    const pages = collection({ label: "Pages", fields: { id: id(), parts: blocks({ blocks: ["quote"] }) } });
    const model = describeModel(defineSite({ collections: { pages }, blocks: site.blocks! }), new Map());
    assert.deepEqual(model.collections["pages"]!.fields["parts"], { kind: "blocks", blocks: ["quote"] });
    assert.ok(model.blocks["quote"]);
  });

  it("creates, reads and replaces an entry with its revision", async () => {
    const created = await h.call("save_entry", { collection: "posts", data: { title: "Hello", body: "Some *text*." } });
    assert.equal(created.error, false);
    assert.equal(created.value.id, "hello");

    const read = await h.call("get_entry", { collection: "posts", id: "hello" });
    assert.equal(read.value.data.body.trim(), "Some *text*.");
    assert.equal(read.value.revision, created.value.revision);

    const saved = await h.call("save_entry", {
      collection: "posts",
      id: "hello",
      revision: read.value.revision,
      data: { ...read.value.data, title: "Hello again" },
    });
    assert.equal(saved.error, false);

    const listed = await h.call("list_entries", { collection: "posts" });
    assert.deepEqual(listed.value.entries, [{ id: "hello", title: "Hello again" }]);
  });

  it("refuses a save over a newer revision, and says what to do", async () => {
    const stale = await h.call("save_entry", { collection: "posts", id: "hello", revision: "0000", data: { title: "Late" } });
    assert.equal(stale.error, true);
    assert.match(stale.value, /Read it again/);
  });

  it("refuses an update without a revision", async () => {
    const result = await h.call("save_entry", { collection: "posts", id: "hello", data: { title: "Blind" } });
    assert.equal(result.error, true);
    assert.match(result.value, /revision/);
  });

  it("returns the field issues of invalid data", async () => {
    const result = await h.call("save_entry", { collection: "posts", data: { title: "x".repeat(30) } });
    assert.equal(result.error, true);
    assert.match(result.value, /"issues"/);
  });

  it("uploads base64 into the folder of an entry, and gives the same file for the same bytes", async () => {
    const result = await h.call("upload_media", { name: "Cover.png", folder: "media/posts/hello", content: PNG, accept: "image" });
    assert.equal(result.error, false, result.value);
    assert.equal(result.value.path, "/media/posts/hello/cover.png");
    assert.equal(result.value.width, 1);
    const again = await h.call("upload_media", { name: "Other.png", content: PNG });
    assert.deepEqual([again.value.path, again.value.existing], ["/media/posts/hello/cover.png", true]);
  });

  it("uploads a GPX track for a field that takes a list of types, and refuses an image there", async () => {
    const gpx = Buffer.from('<?xml version="1.0"?><gpx version="1.1" creator="test"></gpx>').toString("base64");
    const track = await h.call("upload_media", { name: "Ridge.gpx", folder: "media", content: gpx, accept: ["gpx", "kml"] });
    assert.equal(track.error, false, track.value);
    assert.equal(track.value.path, "/media/ridge.gpx");
    const image = await h.call("upload_media", { name: "Cover.png", content: PNG, accept: ["gpx"] });
    assert.equal(image.error, true);
    assert.match(image.value, /GPX tracks/);
  });

  it("names the reference sets, and finds their items by a part of the title (#280)", async () => {
    const model = await h.call("describe_model");
    assert.deepEqual(model.value.references, { places: { label: "Places" } });
    assert.equal((await h.call("find_reference_items", { name: "places" })).error, true, "no index yet");

    mkdirSync(join(h.root, ".mica/references"), { recursive: true });
    writeFileSync(join(h.root, referenceIndexPath("places")), serializeReferenceIndex([{ id: "toedi", title: "Tödi" }, { id: "eiger", title: "Eiger" }]));
    const found = await h.call("find_reference_items", { name: "places", query: "töd" });
    assert.deepEqual(found.value, { items: [{ id: "toedi", title: "Tödi" }], total: 1 });
  });

  it("does not read a file on this machine for a remote agent", async () => {
    const result = await h.call("upload_media", { name: "x.png", file: "/etc/hosts" });
    assert.equal(result.error, true);
    assert.match(result.value, /base64/);
  });

  it("lists the drafts with their revisions, and discards them", async () => {
    const before = await h.call("get_changes");
    const paths = Object.fromEntries(
      (before.value.changes as Array<{ path: string; revision?: string | null }>).map((change) => [change.path, change.revision ?? null]),
    );
    assert.ok(Object.keys(paths).includes("posts/hello/index.json"));

    const discarded = await h.call("discard_changes", { paths });
    assert.equal(discarded.error, false, discarded.value);
    const after = await h.call("get_changes");
    assert.deepEqual(after.value.changes, []);
  });

  it("saves a singleton", async () => {
    const read = await h.call("get_singleton", { name: "settings" });
    const saved = await h.call("save_singleton", { name: "settings", data: { siteName: "Mica" }, revision: read.value.revision });
    assert.equal(saved.error, false, saved.value);
  });

  it("refuses a page on another site", async () => {
    const response = await h.rpc("tools/list", {}, { origin: "https://evil.example" });
    assert.equal(response.status, 403);
  });
});

describe("a half-finished draft", () => {
  const notes = defineSite({
    collections: {
      notes: collection({
        label: "Notes",
        fields: {
          title: text({ label: "Title", required: true }),
          id: id({ from: "title" }),
          body: richText({ blocks: ["quote"] }),
          related: relation({ collection: "notes" }),
          parts: blocks({ blocks: ["quote"] }),
        },
      }),
    },
    singletons: { about: singleton({ label: "About", fields: { body: richText() } }) },
    blocks: { quote: block({ label: "Quote", fields: { text: text({ label: "Text", required: true }) } }) },
  });
  let h: Harness;
  before(() => {
    h = harness({}, notes);
  });
  after(() => h.close());

  it("says what stops the publication of a draft, and names a tag that is no block", async () => {
    const body = '{% note /%}\n\n{% quote /%}\n\n{% nope %}\nHi\n{% /nope %}';
    const saved = await h.call("save_entry", { collection: "notes", data: { title: "Blocks", body, related: "gone", parts: [{ _block: "nope" }] } });
    assert.equal(saved.error, false, String(saved.value));
    assert.deepEqual(saved.value.problems.map((issue: { path: string }) => issue.path).sort(), ["body.0.text", "parts.0", "related"]);
    assert.deepEqual(saved.value.warnings.map((issue: { message: string }) => issue.message.split(" ")[0]), ['"note"', '"nope"']);

    const good = await h.call("save_entry", { collection: "notes", data: { title: "Good", body: '{% quote text="Hi" /%}' } });
    assert.deepEqual([good.value.problems, good.value.warnings], [undefined, undefined]);
  });

  it("does so for a singleton too", async () => {
    const saved = await h.call("save_singleton", { name: "about", data: { body: "![No](/media/no.png)" }, revision: null });
    assert.equal(saved.error, false, String(saved.value));
    assert.deepEqual(saved.value.problems.map((issue: { path: string }) => issue.path), ["body"]);
  });
});

describe("missing translations", () => {
  const multilingual = defineSite({
    locales: ["en", "de", "fr"],
    collections: { news: collection({ label: "News", fields: { id: id(), title: text({ required: true, localized: true }), summary: text({ localized: true }) } }) },
  });
  let h: Harness;
  before(async () => {
    h = harness({}, multilingual);
    for (const data of [
      { id: "done", title: { en: "Done", de: "Fertig", fr: "Fini" } },
      { id: "half", title: { en: "Half", de: "Halb", fr: null }, summary: { en: "Short", de: null, fr: null } },
    ]) {
      const saved = await h.call("save_entry", { collection: "news", data });
      assert.equal(saved.error, false, String(saved.value));
    }
  });
  after(() => h.close());

  it("lists the count of each locale with missing translations", async () => {
    const listed = await h.call("list_entries", { collection: "news" });
    assert.deepEqual(listed.value.entries, [
      { id: "done", title: "Done" },
      { id: "half", title: "Half", missingTranslations: { de: 1, fr: 2 } },
    ]);
  });

  it("lists only the entries that miss a locale, and refuses an unknown one", async () => {
    const listed = await h.call("list_entries", { collection: "news", missing: "fr" });
    assert.deepEqual(listed.value.entries.map((entry: { id: string }) => entry.id), ["half"]);
    const unknown = await h.call("list_entries", { collection: "news", missing: "en" });
    assert.equal(unknown.error, true);
    assert.match(unknown.value, /Use one of: de, fr/);
  });
});

describe("local files and publish", () => {
  let h: Harness;
  before(() => {
    h = harness({ publish: true, localFiles: true });
  });
  after(() => h.close());

  it("offers publish when it is allowed", async () => {
    assert.ok((await toolNames(h)).includes("publish"));
  });

  it("reads a file on this machine for a local agent", async () => {
    const file = join(h.root, "outside.png");
    writeFileSync(file, Buffer.from(PNG, "base64"));
    const result = await h.call("upload_media", { name: "photo.png", folder: "media", file });
    assert.equal(result.error, false, result.value);
    assert.equal(result.value.path, "/media/photo.png");
  });

  it("publishes the reviewed drafts as one commit", async () => {
    await h.call("save_entry", { collection: "posts", data: { title: "First" } });
    const changes = await h.call("get_changes");
    const paths = Object.fromEntries(
      (changes.value.changes as Array<{ path: string; revision?: string | null }>).map((change) => [change.path, change.revision ?? null]),
    );
    const published = await h.call("publish", { message: "Add the first post", paths });
    assert.equal(published.error, false, published.value);
    assert.equal(git(h.root, "log", "-1", "--format=%s"), "Add the first post");
  });
});

describe("while a newer content model cannot be read", () => {
  it("refuses the writes with the reason, and still reads", async () => {
    const h = harness({ publish: true });
    try {
      const saved = await h.call("save_entry", { collection: "posts", data: { title: "First" } });
      assert.equal(saved.error, false, saved.value);

      mkdirSync(join(h.root, ".mica"), { recursive: true });
      writeFileSync(join(h.root, MANIFEST_PATH), JSON.stringify({ ...createManifest(site, "test"), protocolVersion: PROTOCOL_VERSION + 1 }));
      await h.ctx.refreshModel({ force: true });

      const writes: Array<[string, Record<string, unknown>]> = [
        ["save_entry", { collection: "posts", id: "first", revision: saved.value.revision, data: { title: "First, new" } }],
        ["save_singleton", { name: "settings", data: { siteName: "Mica" }, revision: null }],
        ["delete_entry", { collection: "posts", id: "first", revision: saved.value.revision }],
        ["upload_media", { name: "photo.png", content: PNG }],
        ["discard_changes", { paths: { "posts/first/index.json": saved.value.revision } }],
        ["publish", { message: "Try", paths: { "posts/first/index.json": saved.value.revision } }],
      ];
      for (const [name, args] of writes) {
        const result = await h.call(name, args);
        assert.equal(result.error, true, name);
        assert.equal(result.value, MODEL_UNREADABLE, name);
      }

      const read = await h.call("get_entry", { collection: "posts", id: "first" });
      assert.equal(read.error, false, read.value);
      assert.equal(read.value.data.title, "First");
    } finally {
      h.close();
    }
  });
});

describe("scopes", () => {
  /** A gate that grants only these scopes, as the OAuth gate does after verifying a token. */
  const grant = (scopes: string[]): MiddlewareHandler<Env> => async (c, next) => {
    c.set("access", { identity: { subject: "s1", email: "ada@example.com", name: "Ada" } });
    c.set("grant", {
      token: "t",
      clientId: "https://client.example/meta.json",
      clientName: "Test agent",
      scopes,
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      resource: `${ORIGIN}/mcp`,
      resourceMetadataUrl: `${ORIGIN}/.well-known/oauth-protected-resource/mcp`,
    });
    await next();
  };

  it("answers a write without its scope with a scope challenge", async () => {
    const h = harness({ gate: [grant([SCOPES.read])] });
    try {
      const response = await h.rpc("tools/call", { name: "save_entry", arguments: { collection: "posts", data: { title: "No" } } });
      assert.equal(response.status, 403);
      const challenge = response.headers.get("www-authenticate") ?? "";
      assert.match(challenge, /insufficient_scope/);
      // The scopes it has, too: a client that asks for exactly these keeps read.
      assert.match(challenge, /scope="content:read content:write"/);
      assert.match(challenge, /resource_metadata=/);

      const read = await h.call("describe_model");
      assert.equal(read.error, false);
    } finally {
      h.close();
    }
  });

  it("writes with the write scope", async () => {
    const h = harness({ gate: [grant([SCOPES.read, SCOPES.write])] });
    try {
      const saved = await h.call("save_entry", { collection: "posts", data: { title: "Yes" } });
      assert.equal(saved.error, false, saved.value);
    } finally {
      h.close();
    }
  });
});
