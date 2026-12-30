/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * The script in each page of the app's preview. A tap on a text, an image or a date tells the app its field; the app
 * opens it below the page. The app calls `window.micaPage`, and hears `select` and `ready`. On a page of the self-hosted
 * preview, the script of the web editor runs. Anywhere else, it does nothing.
 */

import { alsoOf, ATTRIBUTE, BLOCK, CONTROLS, fieldElement, isIn, isPart, RESOLVED, scan, startPreview, UNRESOLVED, type Models } from "../preview/client.js";
import { markerOfKey, type FieldMarker } from "../preview/markers.js";
import { EDITORS } from "./contract.js";
import { follow } from "./follow.js";
import { boxOf, Frames } from "./frames.js";
import { update } from "./update.js";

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
/** Above a field, in pixels. */
const SPACE = 24;
/** How long a page can take to be as long as before, in milliseconds. */
const PATIENCE = 800;

const frame = (): Promise<unknown> => new Promise((done) => requestAnimationFrame(done));

/** The field of a tap. A tap beside the text of a button, such as on its icon, means the text. */
function fieldAt(target: Element): Element | null {
  const control = target.closest(CONTROLS);
  const element = target.closest(`[${ATTRIBUTE}]`);
  if (control && !(element && control.contains(element))) {
    const inside = [...control.querySelectorAll(`[${ATTRIBUTE}]`)].find(boxOf);
    if (inside) return inside;
  }
  return fieldElement(target);
}

function start(tell: (message: Record<string, unknown>) => void): void {
  const style = document.createElement("style");
  const [chosen, hints] = [new Frames("chosen"), new Frames("hint")];
  let models: Models = { fields: new Map(), main: null };
  let isEditing = false;
  let hint: ReturnType<typeof setTimeout> | undefined;
  /** The field with the frame: an island can make its element again. */
  let field: Chosen | null = null;

  const marked = (): Element[] => [...document.querySelectorAll(`[${ATTRIBUTE}]`)].filter(boxOf);
  /** The places that show exactly this field. */
  const placesOf = (marker: FieldMarker, all: Element[]): Element[] => {
    const own = all.filter((element) => {
      const other = markerOfKey(element.getAttribute(ATTRIBUTE));
      return other?.path === marker.path && isIn(other, marker);
    });
    const items = marker.block === undefined ? [] : own.filter((element) => element.getAttribute(BLOCK) === String(marker.block));
    return items.length > 0 ? items : own;
  };
  const find = (marker: Chosen): Element[] => {
    const all = marked(), own = placesOf(marker, all);
    // The person chose one place; else the first one stands for the field.
    if (own.length > 0) return [own[marker.nth ?? 0] ?? own[0]!];
    // A group or a row finds the fields in it.
    const inside = all.filter((element) => [element.getAttribute(ATTRIBUTE), ...alsoOf(element)].some((key) => isIn(markerOfKey(key), marker)));
    const first = inside.filter((element, index) => inside.findIndex((other) => other.getAttribute(ATTRIBUTE) === element.getAttribute(ATTRIBUTE)) === index);
    return first.filter((element) => !first.some((outer) => outer !== element && outer.contains(element) && isPart(element, `[${ATTRIBUTE}]`)));
  };
  const look = (): void => {
    scan(models);
    if (field && (chosen.elements.length === 0 || !chosen.elements.every((element) => element.isConnected && boxOf(element)))) chosen.show(find(field));
    chosen.placeSoon();
  };

  // An island can add texts after the load.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const watcher = new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(look, 150);
  });
  watcher.observe(document.body, { childList: true, subtree: true, characterData: true });

  Object.assign(window, {
    micaPage: {
      state(next: State): void {
        models = { fields: new Map(Object.entries(next.models).map(([name, paths]) => [name, new Set(paths)])), main: next.main };
        style.textContent = `html { -webkit-tap-highlight-color: transparent; } ${Frames.style(next.colour)}`;
        if (!style.isConnected) document.documentElement.append(style);
        for (const element of document.querySelectorAll(`[${UNRESOLVED}]`)) element.removeAttribute(UNRESOLVED);
        scan(models);
        if (next.isEditing && !isEditing && next.hint) this.hint();
        isEditing = next.isEditing;
        if (!isEditing) this.focus(null, 0, false, false);
      },
      /** Shows for a moment what a tap can open. */
      hint(): void {
        clearTimeout(hint);
        const all = marked().filter((element) => !isPart(element, `[${ATTRIBUTE}]`));
        // A section that only the template marked has no frame around the ones of its texts.
        hints.show(all.filter((element) => !element.hasAttribute(RESOLVED) || !all.some((inner) => inner !== element && element.contains(inner))));
        hint = setTimeout(() => hints.show([]), 1600);
      },
      /** Marks a field. With `move`, it brings it into the part of the page above the form. `null`: no field. */
      focus(marker: Chosen | null, visible: number, smooth: boolean, move: boolean): void {
        field = marker;
        const found = marker ? find(marker) : [];
        chosen.show(found);
        // The frame is around a whole rich text; the paragraph comes into view.
        const place = found[0]?.querySelector(`[${BLOCK}="${marker?.block}"]`) ?? found[0];
        const box = place && boxOf(place);
        if (!move || !box || (box.top >= SPACE && Math.min(box.bottom, box.top + 120) <= visible - SPACE)) return;
        // An address on the page, and not a way from here: another call can come while the page still moves.
        window.scrollTo({ top: window.scrollY + box.top - Math.max(SPACE, (visible - box.height) / 2), behavior: smooth ? "smooth" : "instant" });
      },
      /** The page after a change, in its place. False when it must load again. */
      update(before: string, after: string): boolean {
        if (!update(document, before, after)) return false;
        look();
        return true;
      },
      /** An image that a template draws is another one now. False when the page does not show it as an image. */
      renew(path: string, version: number): boolean {
        const images = [...document.images].filter((image) => new URL(image.currentSrc || image.src, location.href).pathname === path);
        for (const image of images) image.src = `${path}?${version}`;
        return images.length > 0;
      },
      /** After a load, back to the place where the person was. */
      async back(top: number): Promise<void> {
        const end = performance.now() + PATIENCE;
        while (document.documentElement.scrollHeight < top + innerHeight && performance.now() < end) await frame();
        window.scrollTo({ top, behavior: "instant" });
        await frame();
        await frame();
      },
    },
  });

  document.addEventListener(
    "click",
    (event) => {
      if (!(event.target instanceof Element)) return;
      if (!isEditing) {
        // Astro's router would change the page itself, and the app would not know the new one.
        event.target.closest("a[href]")?.setAttribute("data-astro-reload", "");
        return;
      }
      const element = fieldAt(event.target);
      const marker = markerOfKey(element?.getAttribute(ATTRIBUTE) ?? null);
      if (!element || !marker) return;
      event.preventDefault();
      event.stopPropagation();
      const block = element.getAttribute(BLOCK) ?? event.target.closest(`[${BLOCK}]`)?.getAttribute(BLOCK) ?? null;
      const mark: Chosen = { ...marker, ...(block === null ? {} : { block: Number(block) }) };
      mark.nth = Math.max(0, placesOf(mark, marked()).indexOf(element));
      field = mark;
      chosen.show([element]);
      tell({ type: "select", fields: [mark, ...alsoOf(element).map(markerOfKey)] });
    },
    true,
  );
  // "Back" can show the page as it was, and the content can be another one by now.
  addEventListener("pageshow", ({ persisted }) => persisted && location.reload());
  tell({ type: "ready" });
}

/** Starts in the app, or on a page of the self-hosted preview. */
export function startPage(): void {
  if (app) return start((message) => app.postMessage(message));
  const editors = document.documentElement.getAttribute(EDITORS);
  if (editors === null) return;
  startPreview(editors.split(",").filter(Boolean));
  void follow();
}
