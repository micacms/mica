/** `mica check` on real files: what Mica would skip, refuse or render as a gap must be reported. */

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";

import {
  collection,
  createManifest,
  defineSite,
  media,
  MANIFEST_PATH,
  referenceIndexPath,
  referenceSet,
  relation,
  repeater,
  richText,
  serializeReferenceIndex,
  singleton,
  id,
  text,
} from "@micacms/core/internal";

import { checkContent, formatReport, markdocWarnings, type CheckReport } from "../src/check.js";

const site = defineSite({
  root: "./content",
  collections: {
    team: collection({
      label: "Team",
      fields: { name: text({ required: true }), id: id({ from: "name" }) },
    }),
    news: collection({
      label: "News",
      fields: {
        title: text({ required: true }),
        id: id({ from: "title" }),
        author: relation({ collection: "team" }),
        cover: media({ accept: "image" }),
        body: richText(),
        sections: repeater({ fields: { heading: text(), text: richText() } }),
      },
    }),
  },
  singletons: {
    settings: singleton({ label: "Website", fields: { siteName: text({ required: true }) } }),
  },
});

let root = "";

const write = (file: string, contents: string | object) => {
  const target = path.join(root, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, typeof contents === "string" ? contents : JSON.stringify(contents));
};

const problems = (report: CheckReport, level: "error" | "warning") =>
  report.problems.filter((problem) => problem.level === level).map((problem) => `${problem.path}: ${problem.message}`);

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "mica-check-"));
  write(MANIFEST_PATH, createManifest(site, "test"));
  write("team/anna/index.json", { name: "Anna", id: "anna" });
  write("news/hello/index.json", { title: "Hello", id: "hello", author: "anna", cover: { path: "/media/news/hello/cover.jpg" } });
  write("media/news/hello/cover.jpg", "jpeg");
  write("news/hello/body.mdoc", "Hello, **world**.\n");
  write("settings/index.json", { siteName: "Example" });
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("mica check", () => {
  it("passes valid content and counts it", async () => {
    const report = await checkContent(root);
    assert.deepEqual(report.problems, []);
    assert.equal(report.entries, 2);
    assert.equal(report.collections, 2);
    assert.equal(report.singletons, 1);
    assert.match(formatReport(report, root), /0 errors, 0 warnings\./);
  });

  it("lists the plugins that load from the project, and reports one that does not", async () => {
    const plugins = [
      { name: "sample", package: "mica-plugin-sample" },
      { name: "absent", package: "mica-plugin-absent" },
    ];
    write(MANIFEST_PATH, createManifest(defineSite({ collections: site.collections, singletons: site.singletons, plugins }), "test"));
    write("node_modules/mica-plugin-sample/package.json", { name: "mica-plugin-sample", version: "0.1.0", type: "module", exports: { "./server": "./server.js" } });
    const declaration = { name: "sample", hosts: ["api.example.com"], env: [], provides: ["issues"] };
    write("node_modules/mica-plugin-sample/server.js", `export const declaration = ${JSON.stringify(declaration)}; export const issues = () => [];\n`);

    const report = await checkContent(root);
    assert.deepEqual(report.plugins.map(({ name, state }) => ({ name, state })), [
      { name: "sample", state: "loaded" },
      { name: "absent", state: "not-installed" },
    ]);
    assert.deepEqual(problems(report, "error"), [
      `${MANIFEST_PATH}: The plugin absent does not load, so the local editor runs without it. The package mica-plugin-absent is not installed in the project.`,
    ]);
    assert.match(formatReport(report, root), /Plugins:\n {2}sample {2}mica-plugin-sample 0\.1\.0; calls api\.example\.com; reads no variables; provides issues\n/);
  });

  it("reports a missing content model, and names the command that writes it", async () => {
    rmSync(path.join(root, MANIFEST_PATH));
    const report = await checkContent(root);
    assert.equal(report.model, false);
    assert.deepEqual(problems(report, "error"), [`${MANIFEST_PATH}: There is no content model. Run \`npx astro sync\` in the Astro project to write it.`]);
    assert.match(formatReport(report, root), /^Could not read the content model/);
  });

  it("reports a localized ID that two entries have in the same locale", async () => {
    const localized = defineSite({
      locales: ["de", "en"],
      collections: { pages: collection({ label: "Pages", fields: { title: text(), id: id({ from: "title" }), slug: id({ localized: true }) } }) },
    });
    write(MANIFEST_PATH, createManifest(localized, "test"));
    write("pages/about/index.json", { title: "About", id: "about", slug: { de: "ueber-uns", en: "about" } });
    write("pages/team/index.json", { title: "Team", id: "team", slug: { de: "ueber-uns", en: "team" } });
    assert.deepEqual(problems(await checkContent(root), "error"), [
      'pages/about/index.json: slug.de: "ueber-uns" is also the DE value of "team". Each page needs its own.',
      'pages/team/index.json: slug.de: "ueber-uns" is also the DE value of "about". Each page needs its own.',
    ]);
  });

  it("lists the missing translations of each locale as information, not as a problem", async () => {
    const localized = defineSite({
      locales: ["en", "de", "fr"],
      collections: { pages: collection({ label: "Pages", fields: { title: text({ required: true, localized: true }), id: id(), body: richText({ localized: true }) } }) },
      singletons: { settings: singleton({ label: "Website", fields: { claim: text({ localized: true }) } }) },
    });
    write(MANIFEST_PATH, createManifest(localized, "test"));
    write("pages/about/index.json", { title: { en: "About", de: "Über uns", fr: null }, id: "about", body: {} });
    write("pages/about/body.en.mdoc", "Text.\n");
    write("pages/team/index.json", { title: { en: "Team", de: "Team", fr: "Équipe" }, id: "team" });
    write("settings/index.json", { claim: { en: "Well built", de: null, fr: null } });
    const report = await checkContent(root);
    assert.deepEqual(report.problems, []);
    assert.deepEqual(report.missing, { de: ["pages/about", "settings"], fr: ["pages/about", "settings"] });
    assert.match(formatReport(report, root), /Missing translations \(information only\):\n {2}de {7}pages\/about, settings \(2\)\n/);
    assert.match(formatReport(report, root), /0 errors, 0 warnings\./);
  });

  it("reports invalid fields, missing media and dangling relations", async () => {
    write("news/hello/index.json", { id: "hello", author: "nobody", cover: { path: "/media/gone.jpg" } });
    const errors = problems(await checkContent(root), "error");
    assert.ok(errors.some((line) => line.startsWith("news/hello/index.json: title")), errors.join("\n"));
    assert.ok(errors.some((line) => line.includes('there is no "nobody" in "team"')), errors.join("\n"));
    assert.ok(errors.some((line) => line.includes('"/media/gone.jpg" does not exist')), errors.join("\n"));
  });

  it("reports a media value that is a plain path, with the shape that it needs", async () => {
    write("news/hello/index.json", { title: "Hello", id: "hello", author: "anna", cover: "media/cover.jpg" });
    const errors = problems(await checkContent(root), "error");
    assert.ok(errors.some((line) => line.includes('must be a file: { "path": "…" }')), errors.join("\n"));
  });

  it("checks a relation to a reference set against its index, and names a missing index (#280)", async () => {
    const withPlaces = defineSite({
      collections: { tours: collection({ label: "Tours", fields: { title: text(), id: id(), summit: relation({ collection: "places" }) } }) },
      references: { places: referenceSet({ label: "Places", file: "src/data/places.json" }) },
    });
    rmSync(path.join(root, "news"), { recursive: true });
    rmSync(path.join(root, "team"), { recursive: true });
    rmSync(path.join(root, "settings"), { recursive: true });
    write(MANIFEST_PATH, createManifest(withPlaces, "test"));
    write("tours/ridge/index.json", { title: "Ridge", id: "ridge", summit: "eiger" });

    assert.deepEqual(problems(await checkContent(root), "error"), [`${referenceIndexPath("places")}: Places has no index. Build the website, and commit the file.`]);

    write(referenceIndexPath("places"), serializeReferenceIndex([{ id: "toedi", title: "Tödi" }]));
    assert.deepEqual(problems(await checkContent(root), "error"), ['tours/ridge/index.json: summit: there is no "eiger" in "places".']);
  });

  it("reports an image in rich text that is not in the media library, and accepts one from the web", async () => {
    write("media/logo.png", "png");
    write(
      "news/hello/body.mdoc",
      "![Cover](/media/news/hello/cover.jpg)\n\n![Logo](/media/logo.png)\n\n![Web](//cdn.example.com/a.png)\n\n![Old](media/cover.jpg)\n\n" +
        "![Gone](/media/gone.jpg)\n\n![Public](/photo.jpg)\n\n`![Code](media/code.jpg)`\n",
    );
    const report = await checkContent(root);
    assert.deepEqual(problems(report, "error"), [
      'news/hello/body.mdoc: The image "media/cover.jpg" is not in the media library. Its path must start with "/media/".',
      'news/hello/body.mdoc: The image "/media/gone.jpg" does not exist.',
    ]);
    assert.ok(problems(report, "warning").some((line) => line.includes('"/photo.jpg" is not in the media library')));
  });

  it("names the guide for content in the format of 0.16 one time, in place of an error for each file", async () => {
    write("news/hello/index.json", { title: "Hello", id: "hello", author: "anna", cover: { path: "media/cover.jpg" } });
    write("news/hello/media/cover.jpg", "jpeg");
    write("news/second/index.json", { title: "Second", id: "second" });
    write("news/second/body.mdoc", "![A plan](media/the%20plan.jpg)\n");
    write("news/second/media/the plan.jpg", "jpeg");
    const errors = problems(await checkContent(root), "error");
    assert.equal(errors.length, 1, errors.join("\n"));
    assert.match(errors[0]!, /^news\/hello\/index\.json: The content has the format of Mica 0\.16.*\(2 documents\).*https:\/\/mica\.build\/setup\/upgrade-0\.17\.md/);
  });

  it("warns about a folder with too many files", async () => {
    for (let n = 0; n <= 1000; n++) write(`media/2026/12/photo-${n}.jpg`, "jpeg");
    assert.deepEqual(problems(await checkContent(root), "warning"), ["media/2026/12: 1001 files are in this folder. Use subfolders with at most 1000 files each."]);
  });

  it("checks the file and the alt text of a media field with alt", async () => {
    const withAlt = defineSite({
      collections: {
        news: collection({
          label: "News",
          fields: { title: text(), id: id({ from: "title" }), cover: media({ alt: "required" }) },
        }),
      },
    });
    write(MANIFEST_PATH, createManifest(withAlt, "test"));
    rmSync(path.join(root, "team"), { recursive: true });
    rmSync(path.join(root, "settings"), { recursive: true });
    rmSync(path.join(root, "news/hello/body.mdoc"));
    write("news/hello/index.json", { title: "Hello", id: "hello", cover: { path: "/media/news/hello/cover.jpg", alt: "A cover" } });
    assert.deepEqual((await checkContent(root)).problems, []);

    write("news/hello/index.json", { title: "Hello", id: "hello", cover: { path: "/media/gone.jpg", alt: null } });
    const errors = problems(await checkContent(root), "error");
    assert.ok(errors.some((line) => line.includes("cover.alt: cover needs alt text.")), errors.join("\n"));
    assert.ok(errors.some((line) => line.includes('"/media/gone.jpg" does not exist')), errors.join("\n"));
  });

  it("warns about an ID field that does not match the entry's name, and accepts an empty one", async () => {
    write("team/anna/index.json", { name: "Anna", id: "anna-vogt" });
    assert.ok(problems(await checkContent(root), "warning").some((line) => line.includes('"anna-vogt", but the entry is named "anna"')));
    write("team/anna/index.json", { name: "Anna", id: null });
    assert.deepEqual((await checkContent(root)).problems, []);
  });

  it("warns about a file where an entry folder belongs", async () => {
    write("news/notes.json", { title: "Notes" });
    assert.deepEqual(problems(await checkContent(root), "warning"), ['news/notes.json: Not read. Each entry of "news" is a folder with index.json.']);
  });

  it("reports an order file the build cannot read", async () => {
    write("news/_order.json", "{}");
    assert.ok(problems(await checkContent(root), "error").some((line) => line.startsWith("news/_order.json: Must be a JSON array")));
    write("news/_order.json", ["hello"]);
    assert.deepEqual((await checkContent(root)).problems, []);
  });

  it("reports a directory where a file belongs instead of failing", async () => {
    mkdirSync(path.join(root, "news/broken/index.json"), { recursive: true });
    const report = await checkContent(root);
    assert.ok(problems(report, "error").some((line) => line.startsWith("news/broken: Not read")));
  });

  // A conversion from Markdown collections gets these wrong, and Mica skips them without a word.
  it("reports files that Mica would not read as entries", async () => {
    write("team/bob.md", "---\nname: Bob\n---\n");
    write("news/Bad_Name/index.json", { title: "Bad", id: "Bad_Name" });
    write("news/empty/body.mdoc", "No index.\n");
    const report = await checkContent(root);
    assert.ok(problems(report, "warning").some((line) => line.startsWith("team/bob.md: Not read")));
    assert.ok(problems(report, "error").some((line) => line.startsWith("news/Bad_Name: Not read")));
    assert.ok(problems(report, "error").some((line) => line.startsWith("news/empty: Not read: the folder has no index.json")));
  });

  it("warns about fields the model does not have and rich text in the JSON", async () => {
    write("news/hello/index.json", {
      title: "Hello",
      id: "hello",
      tags: ["a"],
      body: "Text in the wrong place.",
      sections: [{ heading: "One", extra: true }],
    });
    const warnings = problems(await checkContent(root), "warning");
    assert.ok(warnings.some((line) => line.includes("tags: the model has no such field")), warnings.join("\n"));
    assert.ok(warnings.some((line) => line.includes("body: rich text belongs in body.mdoc")), warnings.join("\n"));
    assert.ok(warnings.some((line) => line.includes("sections.0.extra: the model has no such field")), warnings.join("\n"));
  });

  it("warns about a Markdoc file that no rich-text field reads, and accepts a nested one", async () => {
    write("news/hello/index.json", { title: "Hello", id: "hello", sections: [{ _key: "kone", heading: "One" }] });
    write("news/hello/content.mdoc", "Wrong name.\n");
    write("news/hello/sections.kone.text.mdoc", "Nested.\n");
    const warnings = problems(await checkContent(root), "warning");
    assert.deepEqual(warnings, ["news/hello/content.mdoc: Not read: no rich-text field has this name. Mica keeps the file."]);
  });

  it("warns about a Markdoc file whose row key no row has (#220)", async () => {
    write("news/hello/index.json", { title: "Hello", id: "hello", sections: [{ _key: "kone", heading: "One" }] });
    write("news/hello/sections.kgone.text.mdoc", "Orphan.\n");
    const warnings = problems(await checkContent(root), "warning");
    assert.deepEqual(warnings, ["news/hello/sections.kgone.text.mdoc: Not read: the list has no such row, or its key is not valid. The next save in Mica deletes the file."]);
  });

  it("reports JSON that does not parse, and an empty singleton", async () => {
    write("team/anna/index.json", "{ name: Anna");
    rmSync(path.join(root, "settings"), { recursive: true });
    rmSync(path.join(root, "news/hello/body.mdoc"));
    const report = await checkContent(root);
    assert.ok(problems(report, "error").some((line) => line.startsWith("team/anna/index.json: Content is not valid JSON")));
    assert.ok(problems(report, "warning").some((line) => line.startsWith('settings/index.json: No content for "Website" yet.')));
  });

  it("warns about what Markdoc renders differently, outside code only", async () => {
    write("news/hello/body.mdoc", "A <mark>word</mark>, a footnote[^1] and {% callout %}x{% /callout %}.\n\n`<b>` and <https://example.com>\n\n```html\n<div>code</div>\n```\n");
    const warnings = problems(await checkContent(root), "warning");
    assert.deepEqual(warnings, [
      "news/hello/body.mdoc: Raw HTML (<mark>) is not rendered: Markdoc escapes it.",
      "news/hello/body.mdoc: Markdoc tags (callout) render only if the website declares them in renderRichText(source, entry.data, { config }).",
      "news/hello/body.mdoc: Footnotes ([^1]) are not Markdoc: they render as plain text.",
      "news/hello/body.mdoc: The editor shows this text read-only, because it contains a {% callout %} tag (line 1).",
    ]);
    assert.deepEqual(markdocWarnings("Plain **Markdown** with a [link](https://example.com).\n"), []);
    assert.deepEqual(markdocWarnings("````md\n```html\n<div>inner</div>\n```\n<p>still code</p>\n````\n"), []);
    assert.deepEqual(markdocWarnings("\\<Bericht tbd>\n"), []);
    assert.deepEqual(markdocWarnings("\\\\<br>\n"), ["Raw HTML (<br>) is not rendered: Markdoc escapes it."]);
  });

  it("warns about a heading without a text, but not about one in code or one that is code", () => {
    assert.match(markdocWarnings("Before\n\n## \n\nAfter\n").join(), /heading is empty/);
    assert.deepEqual(markdocWarnings("## `code`\n\n```md\n##\n```\n\n#hashtag\n"), []);
  });

  it("finds what is left of MDX: a component over several lines, and import and export lines", () => {
    assert.deepEqual(markdocWarnings('<Photo\n  src="a.jpg"\n  wide\n/>\n'), ["Raw HTML (<Photo>) is not rendered: Markdoc escapes it."]);
    const lines = ["Import and export lines of MDX are not Markdoc: they render as plain text."];
    assert.deepEqual(markdocWarnings('import Photo from "../Photo.astro";\n\nText.\n'), lines);
    assert.deepEqual(markdocWarnings('import {\n  Photo,\n} from "../photos";\n'), lines);
    assert.deepEqual(markdocWarnings("export const wide = true;\n"), lines);
    assert.deepEqual(markdocWarnings('```js\nimport a from "a";\n```\n\nWe import "wine" from Italy.\n\n1 < 2\n\n> A quote\n'), []);
  });

  it("names the texts that the editor shows read-only, with the lines", async () => {
    write("news/hello/body.mdoc", "Hello.\n\nA ![a](https://example.com/a.jpg) b.\n\n| a |\n| :-- |\n| 1 |\n");
    assert.deepEqual(problems(await checkContent(root), "warning"), [
      "news/hello/body.mdoc: The editor shows this text read-only, because it contains an image inside a line of text (line 3), a table with aligned columns (line 5).",
    ]);
  });

  it("reports a field kind from a newer @micacms/astro, and checks the rest", async () => {
    const manifest = createManifest(site, "test") as unknown as { collections: Record<string, { fields: Record<string, unknown> }> };
    manifest.collections["team"]!.fields["badge"] = { kind: "hologram" };
    write(MANIFEST_PATH, manifest);
    write("news/hello/index.json", { id: "hello" });

    const errors = problems(await checkContent(root), "error");
    assert.ok(errors.some((line) => line.startsWith(`${MANIFEST_PATH}: Not checked. "Team" uses "badge" (hologram)`)), errors.join("\n"));
    assert.ok(errors.some((line) => line.startsWith("news/hello/index.json: title")), errors.join("\n"));
  });
});
