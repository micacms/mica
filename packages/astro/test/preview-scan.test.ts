/** What the page script marks, also when an island uses an element again. On a small page model: only what `scan` uses. */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { scan } from "../src/preview/client.js";
import { encodeMarker } from "../src/preview/markers.js";
import { fields } from "../src/preview/origin.js";

class PageElement {
  readonly attributes = new Map<string, string>();
  readonly children: PageElement[] = [];
  text: { nodeValue: string; parentElement: PageElement } | null = null;
  constructor(readonly tag: string) {}
  getAttribute = (name: string) => this.attributes.get(name) ?? null;
  hasAttribute = (name: string) => this.attributes.has(name);
  setAttribute = (name: string, value: string) => void this.attributes.set(name, value);
  removeAttribute = (name: string) => void this.attributes.delete(name);
  all = (): PageElement[] => this.children.flatMap((child) => [child, ...child.all()]);
  querySelectorAll = (selector: string) =>
    this.all().filter((element) => selector.split(", ").some((one) => {
      const [, tag, name] = /^(\w*)\[([\w-]+)\]$/.exec(one)!;
      return (!tag || tag === element.tag) && element.hasAttribute(name!);
    }));
}

const models = { fields: new Map([["tours", new Set(["title", "subtitle", "height"])]]), main: null };
const text = (id: string, path: string, value: string) => value && value + encodeMarker({ document: "tours", id, path });
const tour = (id: string, subtitle: string) => ({ title: text(id, "title", id), subtitle: text(id, "subtitle", subtitle), height: 3 });

describe("the page script", () => {
  const before = { document: globalThis.document, NodeFilter: globalThis.NodeFilter };
  afterEach(() => void Object.assign(globalThis, before));

  /** A page with one element, which shows a value as an island does. */
  const page = () => {
    const [body, element] = [new PageElement("body"), new PageElement("p")];
    body.children.push(element);
    const createTreeWalker = () => {
      const texts = body.all().flatMap(({ text: one }) => (one ? [one] : []));
      return { nextNode: () => texts.shift() ?? null };
    };
    Object.assign(globalThis, { document: { body, querySelectorAll: body.querySelectorAll, createTreeWalker }, NodeFilter: { SHOW_TEXT: 4 } });
    return (shown: string, own: string | undefined): string | null => {
      element.text = { nodeValue: shown, parentElement: element };
      if (own) element.setAttribute("data-mica-fields", own);
      else element.removeAttribute("data-mica-fields");
      scan(models as never);
      return element.getAttribute("data-mica-field");
    };
  };

  it("marks an element that is used again with the field of what it shows now", () => {
    const [show, a, b] = [page(), tour("a", "Sub"), tour("b", "")];
    assert.equal(show(a.subtitle, fields([a, ["subtitle"]])), '["tours","a","subtitle"]');
    assert.equal(show(b.subtitle || "–", fields([b, ["subtitle"]])), '["tours","b","subtitle"]');
    assert.equal(show(b.title, fields([b, ["title"]])), '["tours","b","title"]');
    assert.equal(show("3", fields([b, ["height"]])), '["tours","b","height"]');
    assert.equal(show("3", undefined), null);
  });
});
