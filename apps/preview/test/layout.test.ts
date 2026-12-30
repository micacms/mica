/** Where the preview finds the content in Mica's clone. */

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, it } from "node:test";

import { contentRootIn } from "../src/layout.js";

const folders: string[] = [];
after(() => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true })));

/** A repository with these files, each with its text. */
function repository(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "mica-preview-layout-"));
  folders.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

describe("the content in the clone", () => {
  it("finds the content root, also in a workspace", () => {
    const repo = repository({
      "sites/www/content/.mica/schema.json": "{}",
      "node_modules/other/content/.mica/schema.json": "{}",
      "deep/a/b/c/d/e/f/.gitkeep": "",
    });
    assert.equal(contentRootIn(repo), "sites/www/content");
  });

  it("takes the folder that the variable names, and waits while there is no content root", () => {
    const repo = repository({ "a/.mica/schema.json": "{}", "b/.mica/schema.json": "{}" });
    assert.throws(() => contentRootIn(repo), /more than one content root: .*Set MICA_CONTENT_PATH/);
    assert.equal(contentRootIn(repo, "b/"), "b");
    assert.equal(contentRootIn(repo, "/b"), "b");
    assert.equal(contentRootIn(repo, "c"), null);
    assert.equal(contentRootIn(join(repo, "not-cloned-yet")), null);
  });
});
