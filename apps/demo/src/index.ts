/** The page of the demo: a bar, the editor in a frame, and Mica's server behind both. */

import type { Commit } from "./git.ts";
import { PAUSED, SITE, type Asked } from "./protocol.ts";
import { startServer } from "./server.ts";

/** A form with its page beside it shows at once what Mica is. */
const FIRST = "/admin/collections/projects/moon-calendar";

const main = document.querySelector("main")!;
const wait = document.querySelector<HTMLElement>("#wait")!;
const says = document.querySelector<HTMLElement>("#says")!;
const other = new BroadcastChannel("mica-demo");

function frame(address: string, title: string): HTMLIFrameElement {
  const made = document.createElement("iframe");
  made.src = address;
  made.title = title;
  return made;
}

/** The one tab with the demo is the last one that somebody opened. */
function pause(): void {
  history.replaceState(null, "", `/?${PAUSED}`);
  main.replaceChildren(wait);
  wait.textContent = "You opened the demo in another tab. To go on here, start over.";
}

function tellCommit({ id, message, files }: Commit): void {
  const strong = document.createElement("strong");
  strong.textContent = "Published.";
  says.replaceChildren(strong, ` On your site, this would be commit ${id.slice(0, 7)} “${message}” with ${files === 1 ? "1 file" : `${files} files`} in your repository.`);
}

/** On a narrow screen, the editor opens a page in a new tab. A phone stops the tab behind it, and this page makes the page. */
function openHere(editor: HTMLIFrameElement): void {
  editor.contentWindow!.addEventListener(
    "click",
    (event) => {
      const link = (event.target as Element | null)?.closest?.("a[target=_blank]") as HTMLAnchorElement | null;
      if (!link || !new URL(link.href).pathname.startsWith(`${SITE}/`) || matchMedia("(min-width: 1024px)").matches) return;
      event.preventDefault();
      const dialog = document.createElement("dialog"), bar = document.createElement("div"), back = document.createElement("button");
      back.textContent = "Back to the editor";
      back.addEventListener("click", () => dialog.close());
      dialog.addEventListener("close", () => dialog.remove());
      bar.append(back);
      dialog.append(bar, frame(link.href, "Page of the website"));
      document.body.append(dialog);
      dialog.showModal();
      // The keyboard can leave the page a little further down.
      window.scrollTo(0, 0);
    },
    true,
  );
}

async function start(): Promise<void> {
  if (!("serviceWorker" in navigator)) {
    throw new Error("The demo needs a service worker, and this browser has none. A private window can be the reason.");
  }
  if (new URL(location.href).searchParams.has(PAUSED)) history.replaceState(null, "", "/");
  // Changes that nobody saved, from the visit before.
  sessionStorage.clear();
  const server = await startServer(tellCommit);
  navigator.serviceWorker.addEventListener("message", ({ data, ports }: MessageEvent<Asked>) => {
    void server.answer(data).then((answered) => ports[0]!.postMessage(answered, "body" in answered && answered.body ? [answered.body] : []));
  });
  navigator.serviceWorker.startMessages();
  await navigator.serviceWorker.register("/service-worker.js");
  await Promise.all([navigator.serviceWorker.ready, server.ready]);
  other.postMessage("here");
  other.addEventListener("message", pause);
  const editor = frame(FIRST, "Mica");
  editor.addEventListener("load", () => openHere(editor));
  main.prepend(editor);
  editor.addEventListener("load", () => wait.remove(), { once: true });
}

document.querySelector("#again")!.addEventListener("click", () => location.assign("/"));
start().catch((error: unknown) => {
  console.error(error);
  wait.textContent = `The demo does not start. ${error instanceof Error ? error.message : ""}`;
});
