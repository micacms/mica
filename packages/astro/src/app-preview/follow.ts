/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/** Keeps a page of the self-hosted preview (`serve.ts`) up to date: it changes only what is different, so that the page stays where it is. */

import { IMPORTED } from "./imported.js";
import { update } from "./update.js";

/** What `/_mica/changes` answers. `changed`: the files of the content, by their path in the project; null when the server does not know them any more. */
export interface Changes {
  version: string;
  changed: string[] | null;
}

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const versionOf = (html: string): string | undefined => /<html data-mica-version="([^"]*)"/.exec(html)?.[1];

export async function follow(): Promise<void> {
  // Astro's router would change the page itself, and the HTML here would be the one of another page.
  document.addEventListener("click", ({ target }) => target instanceof Element && target.closest("a[href]")?.setAttribute("data-astro-reload", ""), true);
  const { pathname } = location;
  let version = document.documentElement.dataset["micaVersion"] ?? "";
  // The server keeps the page of now, so this is the HTML that the browser got.
  let before = await html();
  if (before === null || versionOf(before) !== version) before = null;
  for (;;) {
    const now = await changesSince(version);
    if (!now) {
      // The server starts again, or the pass of the editor ended for a moment.
      await sleep(3000);
      continue;
    }
    if (now.version === version) continue;
    const after = await html();
    // A draft with an error has no page: the last one stays until the next change.
    if (after === null) {
      version = now.version;
      continue;
    }
    if (location.pathname !== pathname || before === null || !now.changed || scriptsRead(now.changed) || !update(document, before, after)) return location.reload();
    renewImages(now.changed, now.version);
    before = after;
    version = versionOf(after) ?? now.version;
  }
}

async function html(): Promise<string | null> {
  const answer = await fetch(location.href).catch(() => null);
  return answer?.ok ? answer.text() : null;
}

async function changesSince(version: string): Promise<Changes | null> {
  const answer = await fetch(`${IMPORTED}changes?since=${encodeURIComponent(version)}`).catch(() => null);
  return answer?.ok ? (answer.json() as Promise<Changes>) : null;
}

/** Whether a script of the page has read one of the files, such as the words of a filter: it does not read it again. */
const scriptsRead = (changed: string[]): boolean =>
  performance.getEntriesByType("resource").some(({ name }) => {
    const path = decodeURI(new URL(name).pathname);
    return path.startsWith(IMPORTED) && changed.includes(path.slice(IMPORTED.length, -".js".length));
  });

/** Another photo can have the name of the one before. */
function renewImages(changed: string[], version: string): void {
  for (const image of document.images) {
    const url = new URL(image.currentSrc || image.src, location.href);
    if (!changed.some((path) => decodeURI(url.pathname) === `/_media/${path}`)) continue;
    url.searchParams.set("v", version);
    image.removeAttribute("srcset");
    image.src = url.href;
  }
}
