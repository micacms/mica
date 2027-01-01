/**
 * Between the editor and its server, which both are in the page of the demo: it hands each request of the editor and of
 * the website's pages to that page. It keeps nothing, because a browser can stop it at any time.
 */

import { PAUSED, SITE, type Answered, type Asked } from "./protocol.ts";

/** What the web server has. */
const FILES = /^\/(admin\/(assets|brand|fonts)|brand|_astro|demo|templates|content)\/|^\/(service-worker\.js|favicon\.ico|)$/;
/** How long the page of the demo has for an answer, in milliseconds: longer than an open page waits for a change. */
const PATIENCE = 30_000;

interface Client {
  url: string;
  frameType: string;
  postMessage(message: unknown, transfer: Transferable[]): void;
}
interface FetchEvent extends Event {
  request: Request;
  respondWith(answer: Promise<Response>): void;
}
const worker = globalThis as unknown as {
  skipWaiting(): Promise<void>;
  clients: { claim(): Promise<void>; matchAll(options: { type: "window"; includeUncontrolled: boolean }): Promise<Client[]> };
  addEventListener(type: "install" | "activate", listener: (event: Event & { waitUntil(work: Promise<unknown>): void }) => void): void;
  addEventListener(type: "fetch", listener: (event: FetchEvent) => void): void;
};

worker.addEventListener("install", (event) => event.waitUntil(worker.skipWaiting()));
worker.addEventListener("activate", (event) => event.waitUntil(worker.clients.claim()));

const isHome = (address: string): boolean => new URL(address).pathname === "/" && !new URL(address).searchParams.has(PAUSED);
const home = async (): Promise<Client | undefined> => (await worker.clients.matchAll({ type: "window", includeUncontrolled: true })).find(({ url, frameType }) => frameType === "top-level" && isHome(url));

async function ask(request: Request, isPage: boolean): Promise<Response> {
  const client = await home();
  // Nobody has the demo open: a tab with a page of it starts the demo again.
  if (!client) return isPage ? Response.redirect("/", 302) : new Response("The demo is closed.", { status: 503 });
  const body = ["GET", "HEAD"].includes(request.method) ? null : await request.arrayBuffer();
  const asked: Asked = { method: request.method, url: request.url, headers: [...request.headers], body, isPage };
  const { port1, port2 } = new MessageChannel();
  const answered = await new Promise<Answered | null>((done) => {
    port1.onmessage = ({ data }: MessageEvent<Answered>) => done(data);
    setTimeout(() => done(null), PATIENCE);
    client.postMessage(asked, [port2, ...(body ? [body] : [])]);
  });
  port1.close();
  if (!answered) return new Response("The tab with the demo gives no answer. Open it again.", { status: 504, headers: { "content-type": "text/plain; charset=utf-8" } });
  return "file" in answered ? fetch(answered.file) : new Response(answered.body, answered);
}

worker.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;
  const isPage = request.mode === "navigate";
  // A link on a page of the website goes to `/`, where the demo is.
  const isLink = isPage && url.pathname === "/" && !!request.referrer && new URL(request.referrer).pathname.startsWith(`${SITE}/`);
  if (FILES.test(url.pathname) && !isLink) return;
  if (url.pathname.startsWith("/admin/")) return event.respondWith(home().then((client) => (client ? fetch("/admin/index.html") : Response.redirect("/", 302))));
  // One address for each page: the editor compares it with the one of the form.
  if (isPage && !url.pathname.startsWith(`${SITE}/`)) return event.respondWith(Promise.resolve(Response.redirect(SITE + url.pathname + url.search, 302)));
  event.respondWith(ask(request, isPage));
});
