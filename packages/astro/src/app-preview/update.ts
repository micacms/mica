/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * Brings the page on the screen from one HTML to the next one, and touches only what is different. So the page stays
 * where it is, and an open menu, a chosen filter and a map keep their state.
 */

/** What the scripts of a page can hold on to: a new one in its place would do nothing. */
const LIVE = "script, astro-island, button, input, select, textarea, details, dialog, video, canvas";

/** Astro counts the islands of a page, so one more component above gives each island below another number. It means nothing after the start. */
const NUMBERS = ["uid", "prefix"];
function unnumbered(element: Element): string {
  const prefixes = [element, ...element.querySelectorAll("astro-island")].flatMap((one) => one.getAttribute("prefix") ?? []);
  const html = element.innerHTML.replace(/(<astro-island[^>]*?) uid="[^"]*"/g, "$1").replace(/(<astro-island[^>]*?) prefix="[^"]*"/g, "$1");
  // The ids that the components made from it.
  return prefixes.reduce((text, prefix) => text.replaceAll(`"${prefix}-`, '"'), html);
}

/** False when the page must load again, because the difference is in a script or in what a script made. Then nothing changed. */
export function update(page: Document, before: string, after: string): boolean {
  const [was, will] = [before, after].map((text) => new DOMParser().parseFromString(text, "text/html")) as [Document, Document];
  // `isEqualNode` does not look into a template.
  const templates = (from: Document) => [...from.querySelectorAll("template")].map((one) => one.innerHTML).join("\n");
  if (templates(was) !== templates(will)) return false;
  const steps: Array<() => void> = [];
  if (!compare(was.documentElement, will.documentElement, page.documentElement, steps)) return false;
  for (const step of steps) step();
  return true;
}

/** Collects the steps for one node. `live` is the node on the page that came from `was`. */
function compare(was: Node, will: Node, live: Node, steps: Array<() => void>): boolean {
  if (was.isEqualNode(will)) return true;
  if (was.nodeName !== will.nodeName || was.nodeName !== live.nodeName) return false;
  if (!(was instanceof Element)) {
    steps.push(() => (live.nodeValue = will.nodeValue));
    return true;
  }
  const [from, to, at] = [was, will as Element, live as Element];
  if (from.localName === "script") {
    // For search engines only. A script of the page can have read any other data already.
    if (from.getAttribute("type") !== "application/ld+json" || to.getAttribute("type") !== "application/ld+json") return false;
    steps.push(() => (at.textContent = to.textContent));
    return true;
  }
  const names = new Set([...from.getAttributeNames(), ...to.getAttributeNames()]);
  const other = [...names].filter((name) => from.getAttribute(name) !== to.getAttribute(name));
  if (from.localName === "astro-island") {
    if (other.some((name) => name !== "props" && !NUMBERS.includes(name))) return false;
    if (!other.includes("props")) return unnumbered(from) === unnumbered(to);
    const props = to.getAttribute("props")!;
    if (at.hasAttribute("ssr")) {
      // Its script did not start yet: the HTML is all that there is, and the script takes the new values later.
      steps.push(() => at.setAttribute("props", props));
      return children(from, to, at, steps);
    }
    // The island makes its own part of the page again when its values change. What stands in its slots, it keeps.
    const slots = (island: Element) => [...island.querySelectorAll("astro-slot")].map(unnumbered).join("\n");
    if (slots(from) !== slots(to)) return false;
    steps.push(() => {
      // Renderers take new values only with `ssr`, as after a change of the page by Astro's router. Astro takes it off again.
      at.setAttribute("ssr", "");
      at.setAttribute("props", props);
    });
    return true;
  }
  steps.push(() => {
    for (const name of other) {
      const value = to.getAttribute(name);
      if (value === null) at.removeAttribute(name);
      else at.setAttribute(name, value);
    }
  });
  return children(from, to, at, steps);
}

function children(was: Element, will: Element, live: Element, steps: Array<() => void>): boolean {
  const [from, to] = [[...was.childNodes], [...will.childNodes]];
  if (from.length === to.length && from.every((node, at) => node.nodeName === to[at]!.nodeName)) {
    return from.every((node, at) => {
      if (node.isEqualNode(to[at]!)) return true;
      const place = onPage(node, from, live);
      return !!place && compare(node, to[at]!, place, steps);
    });
  }
  // Some came or went, such as a paragraph: the equal ones at the start and at the end stay.
  let start = 0, end = 0;
  while (start < Math.min(from.length, to.length) && from[start]!.isEqualNode(to[start]!)) start++;
  while (end < Math.min(from.length, to.length) - start && from[from.length - 1 - end]!.isEqualNode(to[to.length - 1 - end]!)) end++;
  const old = from.slice(start, from.length - end), fresh = to.slice(start, to.length - end);
  if ([...old, ...fresh].some((node) => node instanceof Element && (node.matches(LIVE) || node.querySelector(LIVE)))) return false;
  const gone = old.map((node) => onPage(node, from, live));
  const next = end > 0 ? onPage(from[from.length - end]!, from, live) : null;
  if (gone.includes(null) || (end > 0 && !next)) return false;
  steps.push(() => {
    const place = next ?? gone.at(-1)?.nextSibling ?? null;
    for (const node of gone) node!.parentNode?.removeChild(node!);
    for (const node of fresh) live.insertBefore(live.ownerDocument.importNode(node, true), place);
  });
  return true;
}

/** The node on the page that came from one of the nodes `from`. A script can have added others, so the kind of node counts too. */
function onPage(node: Node, from: Node[], live: Element): Node | null {
  const same = (all: Iterable<Node>) => [...all].filter((other) => other.nodeName === node.nodeName);
  const [mine, there] = [same(from), same(live.childNodes)];
  return mine.length === there.length ? there[mine.indexOf(node)]! : (there.find((other) => other.isEqualNode(node)) ?? null);
}
