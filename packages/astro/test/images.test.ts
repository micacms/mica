/** Image fields reach Astro's `image()` as paths from the entry's file. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { media, object, text } from "@micacms/core/internal";

import { imagePathsFromEntry } from "../src/images.js";

const fields = {
  title: text(),
  cover: media({ accept: "image", alt: "required" }),
  gallery: media({ accept: "image", multiple: true }),
  file: media(),
  seo: object({ fields: { image: media({ accept: "image" }) } }),
};

describe("imagePathsFromEntry", () => {
  it("rewrites image paths to paths from the entry's file, and leaves other media alone", () => {
    const data = imagePathsFromEntry(
      fields,
      {
        title: "Haus",
        cover: { path: "/media/projects/haus/a.jpg", alt: "A house" },
        gallery: [{ path: "/media/projects/haus/b.jpg" }, { path: "/media/c.jpg" }],
        file: { path: "/media/projects/haus/plan.pdf" },
        seo: { image: { path: "/media/projects/haus/og.png" } },
      },
      "projects/haus/index.json",
    );

    assert.deepEqual(data["cover"], { path: "../../media/projects/haus/a.jpg", alt: "A house" });
    assert.deepEqual(data["gallery"], [{ path: "../../media/projects/haus/b.jpg" }, { path: "../../media/c.jpg" }]);
    assert.deepEqual(data["file"], { path: "/media/projects/haus/plan.pdf" });
    assert.deepEqual(data["seo"], { image: { path: "../../media/projects/haus/og.png" } });
  });

  it("leaves empty values as they are", () => {
    const data = imagePathsFromEntry(fields, { cover: null, gallery: [] }, "projects/haus/index.json");
    assert.equal(data["cover"], null);
    assert.deepEqual(data["gallery"], []);
  });
});

describe("an image path out of the content root (#213, N15)", () => {
  it("never reaches Astro's image()", () => {
    const fields = { cover: media({ accept: "image" }) };
    assert.throws(() => imagePathsFromEntry(fields, { cover: { path: "../../etc/x.png" } }, "news/a/index.json"), /relative segment/);
  });
});
