/** Mica's server in this page: the same runtime as the local editor and the self-hosted Mica, on the memory of the page. */

import "./node/globals.ts";

import type { Manifest } from "@micacms/astro/app-preview/contract";
import { createApp, createLogger, createRuntimeContext, deriveRuntime, loadSchema, type OwnerPolicy } from "@micacms/runtime";

import { memoryTree, type Commit } from "./git.ts";
import { Memory, memoryFiles, type Example } from "./memory.ts";
import { mount } from "./node/fs.ts";
import { Pages } from "./pages.ts";
import { SITE, type Answered, type Asked } from "./protocol.ts";

const get = async (address: string): Promise<Response> => {
  const answer = await fetch(address);
  if (!answer.ok) throw new Error(`${address}: ${answer.status}`);
  return answer;
};

export interface DemoServer {
  answer(asked: Asked): Promise<Answered>;
  ready: Promise<unknown>;
}

export async function startServer(onCommit: (commit: Commit) => void): Promise<DemoServer> {
  const [example, manifest, others] = await Promise.all([
    get("/templates/content.json").then((answer) => answer.json() as Promise<Example>),
    get("/templates/manifest.json").then((answer) => answer.json() as Promise<Manifest>),
    get("/templates/others.txt").then((answer) => answer.text()),
  ]);
  const memory = await Memory.of(example);
  mount(memory);
  const files = memoryFiles(memory);
  const pages = new Pages(memory, manifest, others);
  memory.onChange = (paths) => pages.change(paths);

  const policy: OwnerPolicy = {
    owner: "managed",
    publishAvailability: () => ({ enabled: true }),
    prepare: async () => {},
    commitAuthor: (editor) => editor,
    push: async (_, revision) => ({ state: "published", revision }),
    syncStatus: () => ({ lastSyncAt: new Date().toISOString(), behind: 0, error: null, pendingPush: null, refused: null, conflicts: [] }),
    sync: async () => {},
  };
  const schema = await loadSchema(files);
  const context = createRuntimeContext({
    config: {
      ...deriveRuntime({
        MICA_LOG_LEVEL: "error",
        PORT: 80,
        MICA_PUBLIC_URL: location.origin,
        MICA_CONTENT_ROOT: "/site/content",
        MICA_MAX_UPLOAD_BYTES: 25 * 1024 * 1024,
        MICA_TRUST_PROXY: false,
        MICA_MCP_PUBLISH: false,
      }),
      HOST: location.hostname,
      // The requests come from this page and not over a network. A browser hides their `Origin`.
      isLoopback: true,
    },
    model: schema.site,
    readOnly: schema.readOnly,
    files,
    schemaRevision: await files.revision(".mica/schema.json"),
    logger: createLogger({ level: "error", pretty: false }),
    operational: () => ({ auth: "none: this is a demo" }),
    policy,
    tree: memoryTree(memory, onCommit),
    preview: async () => ({ state: "live", address: location.origin + SITE, detail: null }),
    previewFrames: [location.origin],
  });
  const app = createApp(context);

  return {
    ready: pages.ready,
    async answer({ method, url, headers, body }) {
      const address = new URL(url);
      if (!/^\/(api\/|health$)/.test(address.pathname)) return pages.answer(address);
      const answer = await app.fetch(new Request(url, { method, headers, body }));
      return { status: answer.status, headers: [...answer.headers], body: answer.body ? await answer.arrayBuffer() : null };
    },
  };
}
