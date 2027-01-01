/** `mica import` moves Astro collections into Mica, from Astro's own data store. */

import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";

import {
  block,
  blocks,
  collection,
  createManifest,
  date,
  defineSite,
  object,
  MANIFEST_PATH,
  location,
  media,
  relation,
  richText,
  singleton,
  id,
  tags,
  text,
} from "@micacms/core/internal";

import { checkContent } from "../src/check.js";
import { unflatten } from "../src/devalue.js";
import { importCollections } from "../src/import.js";

/** The flattened `devalue` format that Astro writes, for the values a data store holds. */
function flatten(root: unknown): unknown[] {
  const out: unknown[] = [];
  const add = (value: unknown): number => {
    if (value === undefined) return -1;
    const index = out.push(null) - 1;
    if (value instanceof Map) out[index] = ["Map", ...[...value].flatMap(([k, v]) => [add(k), add(v)])];
    else if (value instanceof Date) out[index] = ["Date", value.toISOString()];
    else if (Array.isArray(value)) out[index] = value.map(add);
    else if (value !== null && typeof value === "object") {
      out[index] = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, add(v)]));
    } else out[index] = value;
    return index;
  };
  add(root);
  return out;
}

const site = defineSite({
  collections: {
    team: collection({ label: "Team", fields: { name: text(), id: id({ from: "name" }) } }),
    blog: collection({
      label: "Blog",
      sortable: true,
      fields: {
        title: text({ required: true }),
        id: id({ from: "title" }),
        published: date(),
        updated: date({ includeTime: true }),
        seo: object({ fields: { title: text() } }),
        author: relation({ collection: "team" }),
        cover: media({ accept: "image", alt: "required" }),
        thumbnail: media({ accept: "image" }),
        topics: tags(),
        body: richText(),
      },
    }),
  },
  singletons: { settings: singleton({ label: "Settings", fields: { siteName: text() } }) },
});

let project = "";
let root = "";

const write = (file: string, contents: string | object) => {
  const target = path.join(project, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, typeof contents === "string" ? contents : JSON.stringify(contents));
};

const store = (collections: Record<string, Array<Record<string, unknown>>>) => {
  const map = new Map<string, unknown>([["meta::meta", new Map([["astro-version", "7.2.9"]])]]);
  for (const [name, entries] of Object.entries(collections)) map.set(name, new Map(entries.map((entry) => [entry["id"], entry])));
  write("store.json", flatten(map));
  return path.join(project, "store.json");
};

beforeEach(() => {
  project = mkdtempSync(path.join(tmpdir(), "mica-import-"));
  root = path.join(project, "content");
  write(`content/${MANIFEST_PATH}`, createManifest(site, "test"));
  write("src/content/blog/photo.jpg", "jpeg");
});

afterEach(() => rmSync(project, { recursive: true, force: true }));

describe("devalue", () => {
  it("reads what Astro writes: maps, dates, nested objects and undefined", () => {
    const value = new Map([["a", { when: new Date("2026-01-15T00:00:00Z"), list: [1, undefined, "x"] }]]);
    const back = unflatten(flatten(value)) as Map<string, { when: Date; list: unknown[] }>;
    assert.equal(back.get("a")!.when.toISOString(), "2026-01-15T00:00:00.000Z");
    assert.deepEqual(back.get("a")!.list, [1, undefined, "x"]);
  });
});

describe("mica import", () => {
  it("converts the items of a blocks field, and reports a block that the field does not permit", async () => {
    const pages = collection({ label: "Pages", fields: { title: text(), id: id(), parts: blocks({ blocks: ["event"] }) } });
    write(`content/${MANIFEST_PATH}`, createManifest(defineSite({ collections: { pages }, blocks: { event: block({ label: "Event", fields: { on: date() } }) } }), "test"));
    const parts = [{ _block: "event", on: new Date("2026-02-01T00:00:00Z") }, { _block: "video", clip: "x" }];
    const from = store({ pages: [{ id: "home", data: { title: "Home", parts } }] });
    const result = await importCollections({ root, project, store: from, map: {}, order: {} });
    assert.match(result.problems.join("\n"), /the block "video" is not permitted here/);
    const written = JSON.parse(readFileSync(path.join(root, "pages/home/index.json"), "utf8")).parts;
    assert.match(written[0]._key, /^[a-z][a-z0-9]{3,15}$/);
    assert.deepEqual({ ...written[0], _key: "" }, { _key: "", _block: "event", on: "2026-02-01" });
    assert.equal(written[1].clip, "x");
  });

  it("converts dates, references, images with alt text, the body and the order", async () => {
    const from = store({
      team: [{ id: "anna", data: { name: "Anna" }, filePath: "src/content/team/anna.md" }],
      blog: [
        {
          id: "2026/second-post",
          data: { title: "Second", published: new Date("2026-02-01T00:00:00Z"), author: { collection: "team", id: "anna" }, image: "__ASTRO_IMAGE_./photo.jpg", imageAlt: "A photo", thumb: "__ASTRO_IMAGE_./photo.jpg", order: 2, topics: ["astro", " web ", "Astro"] },
          body: "# Second\n\nText.\n",
          filePath: "src/content/blog/second.md",
        },
        { id: "first", data: { title: "First", order: 1, topics: "news, mica" }, body: "First.", filePath: "src/content/blog/first.md" },
      ],
      settings: [{ id: "settings", data: { siteName: "Example" } }],
    });

    const result = await importCollections({
      root,
      project,
      store: from,
      map: { "blog.cover": "image", "blog.cover.alt": "imageAlt", "blog.thumbnail": "thumb" },
      order: { blog: "order" },
    });

    assert.deepEqual(result.imported.map((item) => `${item.name}:${item.entries}`).sort(), ["blog:2", "settings:1", "team:1"]);
    assert.deepEqual(result.problems, []);
    const second = JSON.parse(readFileSync(path.join(root, "blog/2026-second-post/index.json"), "utf8"));
    assert.deepEqual(second, {
      title: "Second",
      id: "2026-second-post",
      published: "2026-02-01",
      updated: null,
      seo: { title: null },
      author: "anna",
      cover: { path: "/media/blog/2026-second-post/photo.jpg", alt: "A photo" },
      thumbnail: { path: "/media/blog/2026-second-post/photo-2.jpg" },
      topics: ["astro", "web"],
    });
    assert.deepEqual(JSON.parse(readFileSync(path.join(root, "blog/first/index.json"), "utf8")).topics, ["news", "mica"]);
    assert.ok(existsSync(path.join(root, "media/blog/2026-second-post/photo.jpg")));
    assert.equal(readFileSync(path.join(root, "blog/2026-second-post/body.mdoc"), "utf8"), "# Second\n\nText.\n");
    assert.deepEqual(JSON.parse(readFileSync(path.join(root, "blog/_order.json"), "utf8")), ["first", "2026-second-post"]);
    assert.equal(JSON.parse(readFileSync(path.join(root, "settings/index.json"), "utf8")).siteName, "Example");
    assert.deepEqual((await checkContent(root)).problems.filter((problem) => problem.level === "error"), []);
  });

  it("puts the files directly into the library with `flat`, each file once", async () => {
    mkdirSync(path.join(project, "src/content/blog/other"), { recursive: true });
    writeFileSync(path.join(project, "src/content/blog/other/photo.jpg"), "another photo");
    const image = { image: "__ASTRO_IMAGE_./photo.jpg", imageAlt: "A photo" };
    const from = store({
      blog: [
        { id: "one", data: { title: "One", ...image, thumb: "__ASTRO_IMAGE_./photo.jpg" }, filePath: "src/content/blog/one.md" },
        { id: "two", data: { title: "Two", ...image }, filePath: "src/content/blog/two.md" },
        { id: "three", data: { title: "Three", ...image }, filePath: "src/content/blog/other/three.md" },
      ],
    });
    const result = await importCollections({ root, project, store: from, map: { "blog.cover": "image", "blog.cover.alt": "imageAlt", "blog.thumbnail": "thumb" }, only: ["blog"], flat: true });
    const read = (id: string) => JSON.parse(readFileSync(path.join(root, `blog/${id}/index.json`), "utf8"));
    assert.deepEqual(result.imported, [{ name: "blog", entries: 3 }]);
    assert.deepEqual([read("one").cover.path, read("one").thumbnail.path, read("two").cover.path], Array(3).fill("/media/photo.jpg"));
    assert.equal(read("three").cover.path, "/media/three-photo.jpg");
    assert.equal(readFileSync(path.join(root, "media/three-photo.jpg"), "utf8"), "another photo");
  });

  it("names keys that it did not import, two ids that give one id, and a missing image", async () => {
    const from = store({
      blog: [
        { id: "Hello", data: { title: "A", tags: ["x"], image: "__ASTRO_IMAGE_./gone.jpg" }, filePath: "src/content/blog/a.md" },
        { id: "hello", data: { title: "B" }, filePath: "src/content/blog/b.md" },
      ],
    });
    const result = await importCollections({ root, project, store: from, map: { "blog.cover": "image" }, only: ["blog"] });

    assert.ok(result.problems.some((line) => line.includes('"hello" and "Hello" both become "hello"')), result.problems.join("\n"));
    assert.ok(result.problems.some((line) => line.includes('the file "./gone.jpg" does not exist')), result.problems.join("\n"));
    assert.ok(result.problems.some((line) => line === "blog: not imported: tags. Map them with --map, or leave them out."), result.problems.join("\n"));
  });

  it("takes the ID and other fields from the parts of an Astro id", async () => {
    const from = store({
      blog: [
        { id: "2024/hello", data: { title: "A" } },
        { id: "2025/hello", data: { title: "B" } },
        { id: "2025/bye", data: { title: "C" } },
      ],
    });
    const result = await importCollections({ root, project, store: from, map: { "blog.id": "@id.last", "blog.topics": "@id.1", "blog.seo.title": "@id" }, only: ["blog"] });
    const hello = JSON.parse(readFileSync(path.join(root, "blog/hello/index.json"), "utf8"));
    assert.deepEqual([hello.id, hello.topics, hello.seo.title], ["hello", ["2024"], "2024/hello"]);
    assert.ok(existsSync(path.join(root, "blog/bye/index.json")));
    assert.deepEqual(result.problems, ['blog: "2025/hello" and "2024/hello" both become "hello". Not imported: "2025/hello".']);
  });

  it("removes the import lines of an MDX body, and names the entries", async () => {
    const body = 'import Photo from "../Photo.astro";\nimport {\n  A,\n} from "../a";\n\nText.\n\n```js\nimport b from "b";\n```\n\n<Photo />\n';
    const from = store({
      blog: [
        { id: "a", data: { title: "A" }, body, filePath: "src/content/blog/a.mdx" },
        { id: "b", data: { title: "B" }, body, filePath: "src/content/blog/b.md" },
      ],
    });
    const result = await importCollections({ root, project, store: from, only: ["blog"] });
    assert.equal(readFileSync(path.join(root, "blog/a/body.mdoc"), "utf8"), 'Text.\n\n```js\nimport b from "b";\n```\n\n<Photo />\n');
    assert.equal(readFileSync(path.join(root, "blog/b/body.mdoc"), "utf8"), body);
    assert.deepEqual(result.problems, ["blog: removed the import lines of MDX from a. Look at the components in these texts: Markdoc does not run them."]);
  });

  it("finds an image in `public/` and in the directory of `images`", async () => {
    write("public/img/one.jpg", "one");
    write("src/images/two.jpg", "two");
    const from = store({
      blog: [
        { id: "one", data: { title: "One", thumbnail: "/img/one.jpg" }, filePath: "src/content/blog/one.md" },
        { id: "two", data: { title: "Two", thumbnail: "two.jpg" }, filePath: "src/content/blog/two.md" },
      ],
    });
    const options = { root, project, store: from, only: ["blog"] };
    assert.deepEqual((await importCollections(options)).problems, ['blog/two: thumbnail: the file "two.jpg" does not exist.']);
    rmSync(path.join(root, "blog"), { recursive: true });
    assert.deepEqual((await importCollections({ ...options, images: "src/images" })).problems, []);
    assert.equal(readFileSync(path.join(root, "media/blog/one/one.jpg"), "utf8"), "one");
    assert.equal(readFileSync(path.join(root, "media/blog/two/two.jpg"), "utf8"), "two");
  });

  it("does not write over a collection that is already in the content root", async () => {
    write("content/blog/old.json", "{}");
    const from = store({ blog: [{ id: "a", data: { title: "A" } }] });
    await assert.rejects(importCollections({ root, project, store: from, only: ["blog"] }), /content root\. Delete it/);
  });
});

describe("mica import, edge cases", () => {
  it("keeps the day of a date that Astro read as midnight on this computer, such as `Jul 08 2022`", async () => {
    const zone = process.env["TZ"];
    try {
      for (const TZ of ["Europe/Zurich", "America/New_York", "UTC"]) {
        process.env["TZ"] = TZ;
        const from = store({
          blog: [
            { id: "words", data: { title: "Words", published: new Date("Jul 08 2022") } },
            { id: "iso", data: { title: "ISO", published: new Date("2022-07-08") } },
          ],
        });
        await importCollections({ root, project, store: from, only: ["blog"] });
        for (const name of ["words", "iso"]) {
          assert.equal(JSON.parse(readFileSync(path.join(root, `blog/${name}/index.json`), "utf8")).published, "2022-07-08", `${name} in ${TZ}`);
        }
        rmSync(path.join(root, "blog"), { recursive: true });
      }
    } finally {
      if (zone === undefined) delete process.env["TZ"];
      else process.env["TZ"] = zone;
    }
  });

  it("keeps the time of a date with time, fills an object from a flat key, and maps the body", async () => {
    const from = store({
      blog: [{ id: "a", data: { title: "A", updated: new Date("2026-03-05T10:00:00Z"), metaTitle: "Meta" }, body: "Text.", filePath: "src/content/blog/a.md" }],
    });
    const result = await importCollections({ root, project, store: from, only: ["blog"], map: { "blog.seo.title": "metaTitle" } });
    const a = JSON.parse(readFileSync(path.join(root, "blog/a/index.json"), "utf8"));
    assert.equal(a.updated, "2026-03-05T10:00:00.000Z");
    assert.deepEqual(a.seo, { title: "Meta" });
    assert.deepEqual(result.problems, []);
  });

  it("stores a place of `{ lat, lng }` as a GeoJSON Feature, and reports another shape", async () => {
    const places = defineSite({ collections: { offices: collection({ label: "Offices", fields: { title: text(), id: id({ from: "title" }), place: location({ label: "Place" }) } }) } });
    write(`content/${MANIFEST_PATH}`, createManifest(places, "test"));
    const from = store({
      offices: [
        { id: "a", data: { title: "A", place: { lat: 47.37, lng: 8.54, zoom: 12 } } },
        { id: "b", data: { title: "B", place: { lat: 47.37, lng: 8.54 } } },
        { id: "c", data: { title: "C", place: "47.37, 8.54" } },
        { id: "d", data: { title: "D", place: { properties: { name: "Hall", zoom: 9 }, geometry: { coordinates: [8.54, 47.37], type: "Point" }, type: "Feature" } } },
      ],
    });
    const result = await importCollections({ root, project, store: from });
    const placeOf = (name: string) => JSON.parse(readFileSync(path.join(root, `offices/${name}/index.json`), "utf8")).place;
    assert.deepEqual(placeOf("a"), { type: "Feature", geometry: { type: "Point", coordinates: [8.54, 47.37] }, properties: { zoom: 12 } });
    assert.deepEqual(placeOf("b").properties, {});
    // The keys are in the order of the format, also when the source has another one.
    assert.equal(
      JSON.stringify(placeOf("d")),
      '{"type":"Feature","geometry":{"type":"Point","coordinates":[8.54,47.37]},"properties":{"zoom":9,"name":"Hall"}}',
    );
    assert.equal(result.problems.length, 1);
    assert.match(result.problems[0]!, /^offices\/c: place: Place must be a GeoJSON Feature/);
  });

  it("names a body that no field took", async () => {
    const plain = defineSite({ collections: { notes: collection({ label: "Notes", fields: { title: text(), id: id({ from: "title" }) } }) } });
    write(`content/${MANIFEST_PATH}`, createManifest(plain, "test"));
    const from = store({ notes: [{ id: "a", data: { title: "A" }, body: "Lost?", filePath: "src/content/notes/a.md" }] });
    const result = await importCollections({ root, project, store: from });
    assert.ok(result.problems.some((line) => line.includes("not imported: the Markdown body")), result.problems.join("\n"));
  });

  it("refuses an Astro id that gives no ID, before it writes anything", async () => {
    const from = store({
      team: [{ id: "anna", data: { name: "Anna" } }],
      blog: [{ id: "---", data: { title: "A" } }],
    });
    await assert.rejects(importCollections({ root, project, store: from }), /the Astro id "---" gives no ID/);
    assert.ok(!existsSync(path.join(root, "team")));
  });
});
