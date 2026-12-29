/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * The script in each page of the app's preview. A tap on a text, an image or a date tells the app its field; the app
 * opens it below the page. The app calls `window.micaPage`, and hears `select` and `ready`. Anywhere else, it does nothing.
 */

import { alsoOf, ATTRIBUTE, BLOCK, fieldElement, isIn, isPart, scan, UNRESOLVED, type Models } from "../preview/client.js";
import { markerOfKey, type FieldMarker } from "../preview/markers.js";

interface State {
  models: Record<string, string[]>;
  main: { document: string; id: string } | null;
  isEditing: boolean;
  /** Shows what a tap can open: not when the same page comes again after a change. */
  hint: boolean;
  /** A colour of the app, for the frames. */
  colour: string;
}
/** A page can show a field in several places, such as a title. `nth` is the one that the person chose. */
type Chosen = FieldMarker & { nth?: number };

const app = (window as unknown as { webkit?: { messageHandlers?: { mica?: { postMessage(message: unknown): void } } } }).webkit?.messageHandlers?.mica;
const CHOSEN = "data-mica-chosen";
const HINT = "data-mica-hint";
/** Above a field, in pixels. */
const SPACE = 24;

function start(tell: (message: Record<string, unknown>) => void): void {
  const style = document.createElement("style");
  let models: Models = { fields: new Map(), main: null };
  let isEditing = false;
  let hint: ReturnType<typeof setTimeout> | undefined;

  const marked = (): Element[] => [...document.querySelectorAll(`[${ATTRIBUTE}]`)].filter((element) => element.getClientRects().length > 0);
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
          [${HINT}]:not([${CHOSEN}]) { outline: 1.5px dashed ${next.colour}; outline-offset: 3px; border-radius: 4px; }
          html { -webkit-tap-highlight-color: transparent; }`;
        document.head.append(style);
        for (const element of document.querySelectorAll(`[${UNRESOLVED}]`)) element.removeAttribute(UNRESOLVED);
        scan(models);
        if (next.isEditing && !isEditing && next.hint) this.hint();
        isEditing = next.isEditing;
        if (!isEditing) choose([]);
      },
      /** Shows for a moment what a tap can open. */
      hint(): void {
        clearTimeout(hint);
        const elements = marked().filter((element) => !isPart(element, `[${ATTRIBUTE}]`));
        for (const element of elements) element.setAttribute(HINT, "");
        hint = setTimeout(() => elements.forEach((element) => element.removeAttribute(HINT)), 1600);
      },
      /** Marks a field, and brings it into the part of the page above the form. `null`: no field. */
      focus(marker: Chosen | null, visible: number, smooth: boolean): void {
        // A group or a row finds the fields in it.
        const all = marker ? marked().filter((element) => [element.getAttribute(ATTRIBUTE), ...alsoOf(element)].some((key) => isIn(markerOfKey(key), marker))) : [];
        const images = marker?.block === undefined ? [] : all.filter((element) => element.getAttribute(BLOCK) === String(marker.block));
        const places = images.length > 0 ? images : all;
        const fields = places.filter((element, index) => places.findIndex((other) => other.getAttribute(ATTRIBUTE) === element.getAttribute(ATTRIBUTE)) === index);
        const found = fields.length === 1 ? [places[marker?.nth ?? 0] ?? fields[0]!] : fields;
        choose(found.filter((element) => !found.some((outer) => outer !== element && outer.contains(element) && isPart(element, `[${ATTRIBUTE}]`))));
        // The frame is around a whole rich text; the paragraph comes into view.
        const place = found[0]?.querySelector(`[${BLOCK}="${marker?.block}"]`) ?? found[0];
        const box = place?.getBoundingClientRect();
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
      const nth = marked()
        .filter((other) => [ATTRIBUTE, BLOCK].every((name) => other.getAttribute(name) === element.getAttribute(name)))
        .indexOf(element);
      tell({ type: "select", fields: [{ ...marker, nth, ...(block === null ? {} : { block: Number(block) }) }, ...alsoOf(element).map(markerOfKey)] });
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
