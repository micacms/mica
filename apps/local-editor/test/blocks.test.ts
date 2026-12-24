/** `mica check` on a `blocks()` field: the example is the format fixture `blocks` of `@micacms/core`. */

import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";

import { MANIFEST_PATH } from "@micacms/core/internal";

import { checkContent } from "../src/check.js";

const FIXTURE = path.join(import.meta.dirname, "../../../packages/core/test/fixtures/format/blocks");

let root = "";
const write = (file: string, contents: string) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), contents);
};
const problems = async () => (await checkContent(root)).problems.map((problem) => `${problem.level} ${problem.path}: ${problem.message}`);

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "mica-check-blocks-"));
  cpSync(path.join(FIXTURE, "content"), root, { recursive: true });
  write(MANIFEST_PATH, readFileSync(path.join(FIXTURE, "model.json"), "utf8"));
  write("media/house.jpg", "jpeg");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("mica check on a blocks() field", () => {
  it("finds no problem in the example", async () => {
    assert.deepEqual(await problems(), []);
  });

  it("warns about the rich text of a block whose key is not valid", async () => {
    const home = readFileSync(path.join(root, "pages/home/index.json"), "utf8").replace("kintro", "Intro").replace('"_block": "imageText"', '"_block": "quote"');
    write("pages/home/index.json", home);
    write("pages/home/parts.Intro.text.mdoc", "Text\n");
    assert.match((await problems()).join("\n"), /warning pages\/home\/parts\.Intro\.text\.mdoc: Not read: .*its key is not valid/);
  });

  it("names an unknown block, a field that a block does not have, a link without an entry and a file without a block", async () => {
    const home = JSON.parse(readFileSync(path.join(root, "pages/home/index.json"), "utf8"));
    home.parts[1].source = "x";
    home.parts.push({ _key: "kother", _block: "video", clip: "film.mp4" });
    home.footer.parts[0].page = "gone";
    write("pages/home/index.json", JSON.stringify(home));
    write("pages/home/parts.klost.text.mdoc", "Text\n");
    const found = await problems();
    assert.equal(found.length, 4, found.join("\n"));
    assert.match(found.join("\n"), /error pages\/home\/index\.json: parts\.2: .*the block "video" is not permitted here/);
    assert.match(found.join("\n"), /warning pages\/home\/index\.json: parts\.1\.source: the model has no such field\. Mica keeps it/);
    assert.match(found.join("\n"), /error pages\/home\/index\.json: footer\.parts\.0\.page: there is no "gone" in "pages"/);
    assert.match(found.join("\n"), /warning pages\/home\/parts\.klost\.text\.mdoc: Not read: the list has no such row/);
  });
});
