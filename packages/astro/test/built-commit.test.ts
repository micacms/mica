/** `mica.json` of a build: the commit of the content, also in a submodule, and no file when Git does not know it. */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { pathToFileURL } from "node:url";

import { commitOf, contentIsBuiltFrom, writeBuiltCommit } from "../src/built-commit.js";
import { micaPreview } from "../src/preview/index.js";

let dir = "";
const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "protocol.file.allow=always", ...args], { cwd, encoding: "utf8", stdio: "pipe" }).trim();

before(async () => {
  dir = await mkdtemp(join(tmpdir(), "mica-built-"));
  for (const name of ["content", "website"]) {
    await mkdir(join(dir, name));
    git(join(dir, name), "init", "-q", "-b", "main");
    await writeFile(join(dir, name, "file.txt"), name);
    git(join(dir, name), "add", "-A");
    git(join(dir, name), "commit", "-qm", name);
  }
  git(join(dir, "website"), "submodule", "add", "-q", join(dir, "content"), "content");
  git(join(dir, "website"), "commit", "-qm", "The content");
});
after(() => rm(dir, { recursive: true, force: true }));

describe("the commit of a build", () => {
  it("is the one of the checkout that the content is in", async () => {
    await mkdir(join(dir, "website", "src"));
    assert.equal(await commitOf(join(dir, "website", "src")), git(join(dir, "website"), "rev-parse", "HEAD"));
    const content = git(join(dir, "content"), "rev-parse", "HEAD");
    assert.equal(await commitOf(join(dir, "website", "content")), content);
    assert.notEqual(content, git(join(dir, "website"), "rev-parse", "HEAD"));
  });

  it("goes into mica.json at the end of a build", async () => {
    const out = join(dir, "dist");
    await mkdir(out);
    const messages: string[] = [];
    const done = micaPreview().hooks["astro:build:done"] as unknown as (options: object) => Promise<void>;
    const build = () => done({ dir: pathToFileURL(`${out}/`), logger: { info: (text: string) => messages.push(text) } });

    contentIsBuiltFrom(join(dir, "missing"));
    assert.equal(await writeBuiltCommit(pathToFileURL(`${out}/`)), false);
    await build();
    assert.equal(messages.length, 1);
    await assert.rejects(readFile(join(out, "mica.json")));

    contentIsBuiltFrom(join(dir, "website", "content"));
    await build();
    assert.deepEqual(JSON.parse(await readFile(join(out, "mica.json"), "utf8")), { commit: git(join(dir, "content"), "rev-parse", "HEAD") });
    assert.equal(messages.length, 1);
  });
});
