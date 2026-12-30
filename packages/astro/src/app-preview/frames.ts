/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * The frames around the fields of a page. They are in a layer of their own above the page, also above a dialog: an
 * outline on the element itself gets cut off in a row that scrolls and at the edge of the screen, and changes its corners.
 */

/** Between an element and its frame, and from the frame to the edge of the screen, in pixels. */
const SPACE = 5, EDGE = 3;
/** A text only for screen readers has one pixel. */
const LEAST = 4;

/** The place of an element on the screen. One without a box of its own has the box of what is in it. */
export function boxOf(element: Element): DOMRect | null {
  let box = element.getBoundingClientRect();
  if (box.width === 0 && box.height === 0 && getComputedStyle(element).display === "contents") {
    const range = document.createRange();
    range.selectNodeContents(element);
    box = range.getBoundingClientRect();
  } else if (!element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return null;
  return box.width > LEAST && box.height > LEAST ? box : null;
}

/** Whether an element stays on the screen while the page moves. */
function isFixed(element: Element): boolean {
  for (let at: Element | null = element; at; at = at.parentElement) if (getComputedStyle(at).position === "fixed") return true;
  return false;
}

/** The parts of the page around an element that cut it off, such as a row that scrolls. */
function cuttersOf(element: Element): Element[] {
  const found: Element[] = [];
  for (let at = element.parentElement; at && at !== document.body; at = at.parentElement) if (getComputedStyle(at).overflow !== "visible") found.push(at);
  return found;
}
const isOutside = (box: DOMRect, cutter: Element): boolean => {
  const edge = cutter.getBoundingClientRect();
  return box.right <= edge.left || box.left >= edge.right || box.bottom <= edge.top || box.top >= edge.bottom;
};

export class Frames {
  private readonly layer = document.createElement("div");
  private readonly shown = new Map<Element, { frame: HTMLElement; fixed: boolean; cutters: Element[] }>();
  private asked = 0;

  constructor(kind: "chosen" | "hint") {
    this.layer.id = `mica-${kind}`;
    this.layer.popover = "manual";
    const place = () => this.placeSoon();
    addEventListener("scroll", place, { passive: true, capture: true });
    addEventListener("resize", place);
    new ResizeObserver(place).observe(document.documentElement);
  }

  static style(colour: string): string {
    return `
      #mica-chosen, #mica-hint { all: initial; position: absolute; inset: 0 auto auto 0; width: 0; height: 0; overflow: visible; pointer-events: none; }
      #mica-chosen > div, #mica-hint > div { box-sizing: border-box; pointer-events: none; border-radius: 8px; }
      #mica-chosen > div { border: 3px solid ${colour}; box-shadow: 0 0 0 1.5px #fffc, inset 0 0 0 1.5px #fffc; }
      #mica-hint > div { border: 1.5px dashed ${colour}; box-shadow: 0 0 0 1px #fff9; }`;
  }

  get elements(): Element[] {
    return [...this.shown.keys()];
  }

  show(elements: Element[]): void {
    this.shown.clear();
    this.layer.replaceChildren();
    if (this.layer.isConnected && this.layer.matches(":popover-open")) this.layer.hidePopover();
    if (elements.length === 0) return;
    for (const element of elements) {
      const frame = document.createElement("div");
      this.layer.append(frame);
      this.shown.set(element, { frame, fixed: isFixed(element), cutters: cuttersOf(element) });
    }
    if (!this.layer.isConnected) document.documentElement.append(this.layer);
    // Again on top, also of a dialog that came in the meantime.
    this.layer.showPopover();
    this.place();
  }

  placeSoon(): void {
    if (this.shown.size === 0 || this.asked) return;
    this.asked = requestAnimationFrame(() => this.place());
  }

  private place(): void {
    this.asked = 0;
    const width = document.documentElement.clientWidth;
    // All boxes first: a frame that moves would make the page count its places again for each one.
    const boxes = [...this.shown].map(([element, one]) => {
      const box = element.isConnected ? boxOf(element) : null;
      return { ...one, box: box && one.cutters.some((cutter) => isOutside(box, cutter)) ? null : box };
    });
    for (const { frame, fixed, box } of boxes) {
      frame.style.display = box ? "block" : "none";
      if (!box) continue;
      // A box of the page moves with it, without a script.
      const [x, y] = fixed ? [0, 0] : [scrollX, scrollY];
      const left = Math.max(EDGE, box.left - SPACE), right = Math.min(width - EDGE, box.right + SPACE);
      const top = fixed ? Math.max(EDGE, box.top - SPACE) : Math.max(EDGE - y, box.top - SPACE);
      Object.assign(frame.style, { position: fixed ? "fixed" : "absolute", left: `${left + x}px`, top: `${top + y}px`, width: `${Math.max(0, right - left)}px`, height: `${box.bottom + SPACE - top}px` });
    }
  }
}
