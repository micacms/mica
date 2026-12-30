import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";

import { gitRunner } from "../src/workspace/git.js";
import { lastContentChange, parseStatus } from "../src/workspace/tree.js";

const status = (...lines: string[]) => lines.map((line) => `${line}\0`).join("");

describe("parseStatus", () => {
  it("leaves out a save's temporary files and the manifest", () => {
    const changes = parseStatus(
      status(
        "?? content/posts/a/index.json",
        "?? content/posts/a/index.json.mica-4242-0",
        " M content/.mica/schema.json",
      ),
      "content",
    );
    assert.deepEqual(
      changes.map((change) => change.path),
      ["posts/a/index.json"],
    );
  });

  it("ignores files outside the content root", () => {
    assert.deepEqual(parseStatus(status(" M src/pages/index.astro"), "content"), []);
  });

  it("takes an ignored file from `--ignored` for no change", () => {
    const changes = parseStatus(status(" M content/posts/a/index.json", "!! content/posts/a/.DS_Store", "!! content/drafts/"), "content");
    assert.deepEqual(
      changes.map((change) => [change.path, change.kind]),
      [["posts/a/index.json", "update"]],
    );
  });
});

describe("lastContentChange", () => {
  let repository: string;
  const git = (day: number, ...args: string[]) => {
    const date = `2026-01-0${day}T10:00:00+00:00`;
    const names = ["-c", "user.name=T", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false"];
    execFileSync("git", [...names, ...args], { cwd: repository, env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }, stdio: "ignore" });
  };
  const commit = (day: number, path: string) => {
    mkdirSync(dirname(join(repository, path)), { recursive: true });
    writeFileSync(join(repository, path), String(day));
    git(day, "add", "-A");
    git(day, "commit", "-m", path);
  };
  const last = async (prefix = "content", directory = repository) => {
    const date = await lastContentChange({ git: gitRunner(directory), prefix, contentRoot: join(directory, prefix) });
    return date && new Date(date).getUTCDate();
  };

  before(() => {
    repository = mkdtempSync(join(tmpdir(), "mica-last-change-"));
    git(1, "init", "-b", "main");
  });
  after(() => rmSync(repository, { recursive: true, force: true }));

  it("does not know it without a commit, nor from the first one", async () => {
    assert.equal(await last(), null);
    commit(1, "content/home/index.json");
    assert.equal(await last(), null);
  });

  it("takes the content, and not the code or the manifest", async () => {
    commit(2, "content/home/index.json");
    commit(3, "src/pages/index.astro");
    commit(4, "content/.mica/schema.json");
    assert.equal(await last(), 2);
  });

  it("takes everything but the manifest when the content is the whole repository", async () => {
    commit(5, ".mica/schema.json");
    assert.equal(await last(""), 4);
  });

  it("takes the day of a merge, and does not know it in a shallow clone", async () => {
    git(6, "switch", "-c", "text");
    commit(6, "content/home/index.json");
    git(6, "switch", "main");
    git(7, "merge", "--no-ff", "-m", "Merge", "text");
    assert.equal(await last(), 7);

    const clone = join(repository, "clone");
    git(7, "clone", "--depth=1", `file://${repository}`, clone);
    assert.equal(await last("content", clone), null);
  });
});
