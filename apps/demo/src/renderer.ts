/** Makes the pages with the templates of the example website and one state of the content. Templates keep what they read, so each change gets a new worker. */

import type { Renderer } from "@micacms/astro/app-preview/contract";

import type { Start, Task, Told } from "./protocol.ts";

const worker = globalThis as unknown as { postMessage(message: Told): void; addEventListener(type: "message", listener: (event: MessageEvent<Task>) => void): void };
const encoder = new TextEncoder();
let renderer: Renderer;

/** The templates read a file at once, so this waits for it. That is allowed in a worker. */
function load(address: string): Uint8Array | null {
  const request = new XMLHttpRequest();
  request.open("GET", address, false);
  request.responseType = "arraybuffer";
  request.send();
  return request.status === 200 ? new Uint8Array(request.response as ArrayBuffer) : null;
}

async function start({ entry, root, content, media }: Start): Promise<void> {
  const all = new Set(content.list);
  const inside = (path: string): string => path.replace(`/site/${root}`, "").replace(/^\//, "");
  globalThis.micaHost = {
    exists: (path) => all.has(inside(path)) || content.list.some((file) => file.startsWith(`${inside(path)}/`)),
    read(path) {
      const file = inside(path);
      const text = content.files[file];
      if (text !== undefined) return encoder.encode(text);
      const found = media[file];
      return typeof found === "string" ? load(found) : (found ?? null);
    },
    list: (path) => {
      const folder = `${inside(path)}/`;
      return [...new Set(content.list.flatMap((file) => (file.startsWith(folder) ? [file.slice(folder.length).split("/")[0]!] : [])))];
    },
    // No template of the example makes a picture.
    picture: () => null,
  };
  renderer = (await import(/* @vite-ignore */ new URL(`/templates/${entry}`, location.origin).href)) as Renderer;
  await renderer.open(content);
}

const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error));

worker.addEventListener("message", ({ data }) => {
  if ("start" in data) {
    start(data.start).then(() => worker.postMessage({ ready: true }), (error: unknown) => worker.postMessage({ failed: describe(error) }));
    return;
  }
  const { id, path } = data;
  renderer.render(path).then((page) => worker.postMessage({ id, page }), (error: unknown) => worker.postMessage({ id, error: describe(error) }));
});
