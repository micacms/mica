/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * The script in each page of the app's preview. A tap on a text, an image or a date tells the app its field; the app
 * opens it below the page. The app calls `window.micaPage`, and hears `select` and `ready`. Anywhere else, it does nothing.
 */

import { alsoOf, ATTRIBUTE, BLOCK, fieldElement, scan, UNRESOLVED, type Models } from "../preview/client.js";
import { markerOfKey, type FieldMarker } from "../preview/markers.js";

interface State {
  models: Record<string, string[]>;
  main: { document: string; id: string } | null;
  isEditing: boolean;
  /** A colour of the app, for the frames. */
  colour: string;
}

const app = (window as unknown as { webkit?: { messageHandlers?: { mica?: { postMessage(message: unknown): void } } } }).webkit?.messageHandlers?.mica;
const CHOSEN = "data-mica-chosen";
const HINT = "data-mica-hint";
/** Above a field, in pixels. */
const SPACE = 24;

function start(tell: (message: Record<string, unknown>) => void): void {
  const root = document.documentElement;
  const style = document.createElement("style");
  let models: Models = { fields: new Map(), main: null };
  let isEditing = false;
  let hint: ReturnType<typeof setTimeout> | undefined;

  const marked = (): Element[] => [...document.querySelectorAll(`[${ATTRIBUTE}]`)];
  const choose = (elements: Element[]): void => {
    for (const element of document.querySelectorAll(`[${CHOSEN}]`)) element.removeAttribute(CHOSEN);
    for (const element of elements) element.setAttribute(CHOSEN, "");
  };

  Object.assign(window, {
    micaPage: {
      state(next: State): void {
        models = { fields: new Map(Object.entries(next.models).map(([name, paths]) => [name, new Set(paths)])), main: next.main };
        style.textContent = `
          [${CHOSEN}] { outline: 3px solid ${next.colour} !important; outline-offset: 5px; border-radius: 4px; }
          [${HINT}] [${ATTRIBUTE}]:not([${CHOSEN}]) { outline: 1.5px dashed ${next.colour}; outline-offset: 3px; border-radius: 4px; }
          html { -webkit-tap-highlight-color: transparent; }`;
        document.head.append(style);
        for (const element of document.querySelectorAll(`[${UNRESOLVED}]`)) element.removeAttribute(UNRESOLVED);
        scan(models);
        if (next.isEditing && !isEditing) this.hint();
        isEditing = next.isEditing;
        if (!isEditing) choose([]);
      },
      /** Shows for a moment what a tap can open. */
      hint(): void {
        clearTimeout(hint);
        root.setAttribute(HINT, "");
        hint = setTimeout(() => root.removeAttribute(HINT), 1600);
      },
      /** Marks a field, and brings it into the part of the page above the form. `null`: no field. */
      focus(marker: FieldMarker | null, visible: number, smooth: boolean): void {
        // A group or a row finds the fields in it.
        const isIn = (key: string | null): boolean => {
          const other = markerOfKey(key);
          return !!marker && !!other && other.document === marker.document && other.id === marker.id && `${other.path}.`.startsWith(`${marker.path}.`);
        };
        const all = marker ? marked().filter((element) => isIn(element.getAttribute(ATTRIBUTE)) || alsoOf(element).some(isIn)) : [];
        const exact = marker?.block === undefined ? all : all.flatMap((element) => (element.getAttribute(BLOCK) === String(marker.block) ? [element] : [...element.querySelectorAll(`[${BLOCK}="${marker.block}"]`)]));
        const found = exact.length > 0 ? exact : all;
        choose(found);
        const box = found[0]?.getBoundingClientRect();
        if (!box || (box.top >= SPACE && Math.min(box.bottom, box.top + 120) <= visible - SPACE)) return;
        // An address on the page, and not a way from here: another call can come while the page still moves.
        window.scrollTo({ top: window.scrollY + box.top - Math.max(SPACE, (visible - box.height) / 2), behavior: smooth ? "smooth" : "instant" });
      },
    },
  });

  document.addEventListener(
    "click",
    (event) => {
      if (!isEditing || !(event.target instanceof Element)) return;
      const element = fieldElement(event.target);
      const marker = markerOfKey(element?.getAttribute(ATTRIBUTE) ?? null);
      if (!element || !marker) return;
      event.preventDefault();
      event.stopPropagation();
      const block = element.getAttribute(BLOCK) ?? event.target.closest(`[${BLOCK}]`)?.getAttribute(BLOCK) ?? null;
      choose([element]);
      tell({ type: "select", fields: [{ ...marker, ...(block === null ? {} : { block: Number(block) }) }, ...alsoOf(element).map(markerOfKey)] });
    },
    true,
  );

  // An island can add texts after the load.
  let timer: ReturnType<typeof setTimeout> | undefined;
  new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(() => scan(models), 150);
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  tell({ type: "ready" });
}

/** Starts in the app only. */
export function startPage(): void {
  if (app) start((message) => app.postMessage(message));
}
