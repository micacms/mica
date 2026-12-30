/** The live preview's field markers: what the loader adds, and what the page reads back. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { media, object, repeater, richText, id, text, textarea } from "@micacms/core/internal";

import { offered } from "../src/preview/client.js";
import { markFields, previewMarkersEnabled } from "../src/preview/mark.js";
import { decodeMarkers, encodeMarker, markerKey, markerOfKey, modelPath, splitMarkers, templateFields } from "../src/preview/markers.js";
import { renderRichText, validateRichText } from "../src/richtext.js";

describe("field markers", () => {
  it("reads back what it wrote, also in another script", () => {
    const marker = { document: "news", id: "grüezi-zürich", path: "facts.2.label" };
    assert.deepEqual(decodeMarkers(`Grüezi ${encodeMarker(marker)}`), [marker]);
  });

  it("adds nothing that people see", () => {
    const visible = encodeMarker({ document: "news", id: "a", path: "title" }).replace(/[\u2064\ufe00-\ufe0f]/gu, "");
    assert.equal(visible, "");
  });

  it("is short: two characters for each byte", () => {
    assert.equal(encodeMarker({ document: "pages", id: "legal", path: "title" }).length, 1 + 2 * "pages.legal.title.".length);
  });

  it("leaves out a marker that a template cut short", () => {
    const marker = encodeMarker({ document: "news", id: "a", path: "title" });
    assert.deepEqual(decodeMarkers(`Title${marker.slice(0, -3)}`), []);
    assert.deepEqual(decodeMarkers(`Title${marker.slice(0, -2)}`), []);
    assert.deepEqual(decodeMarkers("Plain text"), []);
  });

  it("marks text and textarea values, also in objects and rows, and nothing else", () => {
    const fields = {
      title: text(),
      id: id(),
      summary: textarea(),
      seo: object({ fields: { title: text() } }),
      facts: repeater({ fields: { label: text() } }),
    };
    const data = { title: "Haus A", id: "haus-a", summary: "", seo: { title: "SEO" }, facts: [{ label: "One" }, { label: "Two" }] };
    const marked = markFields(fields, data, "projects", "haus-a") as typeof data;

    assert.equal(marked.id, "haus-a");
    assert.equal(marked.summary, "");
    assert.deepEqual(decodeMarkers(marked.title), [{ document: "projects", id: "haus-a", path: "title" }]);
    assert.deepEqual(decodeMarkers(marked.seo.title), [{ document: "projects", id: "haus-a", path: "seo.title" }]);
    assert.deepEqual(decodeMarkers(marked.facts[1]!.label), [{ document: "projects", id: "haus-a", path: "facts.1.label" }]);
  });

  it("leaves out values that a template can use as a link, also a phone number", () => {
    const fields = { a: text(), b: text(), c: text(), d: text(), e: text(), f: text() };
    const data = { a: "/about-us", b: "#team", c: "tel:+41445550100", d: "https://example.com/x", e: "Ask: 10 / 12", f: "+990 40 555 0143" };
    const marked = markFields(fields, data, "site", "site");
    assert.deepEqual({ ...marked, e: data.e }, data);
    assert.equal(decodeMarkers(marked["e"] as string).length, 1);
  });

  it("splits a text from its markers, and reads a key back", () => {
    const marker = { document: "news", id: "a", path: "body" };
    assert.deepEqual(splitMarkers(`# Hi${encodeMarker(marker)}`), { text: "# Hi", markers: [marker] });
    assert.deepEqual(markerOfKey(markerKey(marker)), marker);
    assert.equal(markerOfKey("not json"), null);
  });

  it("marks a rich text, and renderRichText marks the whole text instead, and each block with its place", async () => {
    const marked = markFields({ body: richText() }, { body: "# Hi\n\nOne\n\n- a\n- b" }, "news", "a") as { body: string };
    const html = await renderRichText(marked.body);
    const key = markerKey({ document: "news", id: "a", path: "body" }).replaceAll('"', "&quot;");
    assert.ok(html.startsWith(`<article data-mica-field="${key}">`));
    assert.match(html, /<h1 data-mica-block="0">Hi<\/h1>/);
    assert.match(html, /<p data-mica-block="1">One<\/p>/);
    assert.match(html, /<ul data-mica-block="2">/);
    assert.doesNotMatch(html, /[\u2064\ufe00-\ufe0f]/u);
    assert.deepEqual(validateRichText(marked.body), []);
  });

  it("marks the alt text of an image, with its place in a gallery, and leaves its source as it is", () => {
    const fields = { hero: media({ accept: "image", alt: "required" }), gallery: media({ accept: "image", alt: "optional", multiple: true }), logo: media({ accept: "image" }) };
    const data = { hero: { src: "__ASTRO_IMAGE_./media/a.jpg", alt: "A" }, gallery: [{ src: "x", alt: "" }, { src: "y", alt: "Y" }], logo: { src: "__ASTRO_IMAGE_./media/logo.png", alt: "" } };
    const marked = markFields(fields, data, "pages", "home") as typeof data;
    assert.equal(marked.hero.src, data.hero.src);
    assert.deepEqual(decodeMarkers(marked.hero.alt), [{ document: "pages", id: "home", path: "hero" }]);
    assert.deepEqual(decodeMarkers(marked.gallery[1]!.alt), [{ document: "pages", id: "home", path: "gallery", block: 1 }]);
    assert.deepEqual(decodeMarkers(marked.gallery[0]!.alt), [{ document: "pages", id: "home", path: "gallery", block: 0 }]);
    assert.equal(marked.logo.src, data.logo.src);
  });

  it("finds the field of a path that a template reads: the longest start of it that the model has", () => {
    const fields = new Set(["coverImage", "venue", "venue.place", "tags"]);
    assert.equal(modelPath("coverImage.src", fields), "coverImage");
    assert.equal(modelPath("venue.place.geometry.coordinates.1", fields), "venue.place");
    assert.equal(modelPath("tags", fields), "tags");
    assert.equal(modelPath("length", fields), null);
    assert.equal(modelPath("tags", undefined), null);
  });

  it("keeps the number of a row in the path that it finds", () => {
    const fields = new Set(["sections", "sections.image", "sections.layout", "gallery"]);
    assert.equal(modelPath("sections.2.image.src", fields), "sections.2.image");
    assert.equal(modelPath("sections.0.layout", fields), "sections.0.layout");
    assert.equal(modelPath("gallery.3", fields), "gallery.3");
  });

  it("has no field for a key that a group or a row does not have", () => {
    const fields = new Set(["stops", "stops.label", "venue", "venue.name", "gallery"]);
    assert.equal(modelPath("stops.0.number", fields), null);
    assert.equal(modelPath("venue.height", fields), null);
    assert.equal(modelPath("stops.0", fields), "stops.0");
    assert.equal(modelPath("gallery.0.src", fields), "gallery.0");
  });

  it("reads the fields that a template gave an element, and the props of a component of a package", () => {
    const own = JSON.stringify([["news", "a", "date"]]);
    const passed = JSON.stringify([["height", "news", "a", "height"], ["", "news", "a", "seats"], ["label"], ["*", "news", "a", ""], ["alt", "news", "a", "title", 1]]);
    assert.deepEqual(templateFields(own, passed).map(({ path }) => path), ["height", "seats", "title", "date"]);
    assert.deepEqual(templateFields(own, passed).filter(({ isText }) => isText).map(({ path }) => path), ["title"]);
    assert.deepEqual(templateFields(null, null), []);
    assert.deepEqual(templateFields("no json", null), []);
  });

  it("is on only in dev with MICA_PREVIEW", () => {
    const before = process.env["MICA_PREVIEW"];
    try {
      process.env["MICA_PREVIEW"] = "1";
      assert.equal(previewMarkersEnabled(true), true);
      assert.equal(previewMarkersEnabled(false), false);
      delete process.env["MICA_PREVIEW"];
      assert.equal(previewMarkersEnabled(true), false);
    } finally {
      if (before === undefined) delete process.env["MICA_PREVIEW"];
      else process.env["MICA_PREVIEW"] = before;
    }
  });
});

describe("what an element offers of the fields that its template reads", () => {
  const field = (document: string, path: string, isText = false) => ({ document, id: "a", path, isText });
  const paths = (...of: Parameters<typeof offered>) => offered(...of).map(({ document, path }) => `${document}.${path}`);

  it("is a value first, then a text; each from the form's document first", () => {
    const fields = [field("kinds", "name", true), field("tours", "title", true), field("kinds", "icon"), field("tours", "height"), field("tours", "height")];
    assert.deepEqual(paths(fields, [], { document: "tours", id: "a" }), ["tours.height", "kinds.icon", "tours.title", "kinds.name"]);
    assert.deepEqual(paths(fields, [], null), ["kinds.icon", "tours.height", "kinds.name", "tours.title"]);
  });

  it("is not a field that an element inside it shows, also in part", () => {
    const shown = [field("pages", "sections.0.heading"), field("pages", "title")];
    assert.deepEqual(paths([field("pages", "sections"), field("pages", "sections.0"), field("pages", "sections.0.layout"), field("pages", "title"), field("news", "title")], shown, null), ["pages.sections.0.layout", "news.title"]);
  });

  it("is a list around its rows rather than the label of the list", () => {
    const fields = [field("labels", "tags", true), field("news", "tags")];
    assert.deepEqual(paths(fields, [field("news", "tags.0")], null), ["news.tags", "labels.tags"]);
    assert.deepEqual(paths([field("news", "tags")], [field("news", "tags.0")], null), []);
  });
});
