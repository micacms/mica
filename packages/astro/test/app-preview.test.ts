import assert from "node:assert/strict";
import * as realCrypto from "node:crypto";
import * as realPath from "node:path/posix";
import { test } from "node:test";

import { createHash } from "../src/app-preview/node-crypto.js";
import * as path from "../src/app-preview/node-path.js";

test("the hashes in the app are the ones of Node, also at the edges of a block", () => {
  for (const name of ["sha1", "sha256"]) {
    for (const length of [0, 1, 55, 56, 63, 64, 65, 119, 120, 1000]) {
      const text = "é".repeat(length);
      for (const kind of ["hex", "base64", "base64url"] as const) {
        assert.equal(createHash(name).update(text).digest(kind), realCrypto.createHash(name).update(text).digest(kind), `${name} ${length} ${kind}`);
      }
    }
  }
  assert.equal(createHash("sha256").update("a").update("b").digest("hex"), realCrypto.createHash("sha256").update("ab").digest("hex"));
  assert.throws(() => createHash("md5"), /no hash md5/);
});

test("the paths in the app are the ones of Node", () => {
  const some = ["/a/b/c.txt", "a/b", "./a/../b", "../x/y.tar.gz", "/", ".env", "/a//b/./c", "a", "/../a", "../../b"];
  for (const one of some) {
    assert.equal(path.normalize(one), realPath.normalize(one), `normalize ${one}`);
    for (const name of ["dirname", "basename", "extname", "isAbsolute"] as const) assert.equal(path[name](one), realPath[name](one), `${name} ${one}`);
    for (const other of some) {
      assert.equal(path.join(one, other), realPath.join(one, other), `join ${one} ${other}`);
      assert.equal(path.resolve("/site", one, other), realPath.resolve("/site", one, other), `resolve ${one} ${other}`);
      assert.equal(path.relative(path.resolve(one), path.resolve(other)), realPath.relative(path.resolve(one), path.resolve(other)), `relative ${one} ${other}`);
    }
  }
  assert.equal(path.basename("a/index.json", ".json"), "index");
});
