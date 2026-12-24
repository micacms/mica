import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { after, before, describe, it } from "node:test";

import { previewDirectory } from "../src/preview-directory.js";

describe("the folder of the image previews", () => {
  let project: string;
  before(() => {
    project = mkdtempSync(join(tmpdir(), "mica-previews-"));
    mkdirSync(join(project, "content/node"), { recursive: true });
  });
  after(() => rmSync(project, { recursive: true, force: true }));

  it("is in the temporary folder for a project without node_modules", () => {
    assert.match(relative(tmpdir(), previewDirectory(join(project, "content"))), /^mica[\\/]image-previews-\w{8}$/);
  });

  it("is in the cache of the project, with a folder for each content root", () => {
    mkdirSync(join(project, "node_modules"));
    const [one, two] = [previewDirectory(join(project, "content")), previewDirectory(join(project, "content/node"))];
    assert.match(relative(project, one), /^node_modules[\\/]\.cache[\\/]mica[\\/]image-previews-\w{8}$/);
    assert.notEqual(one, two);
  });
});
