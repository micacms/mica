/** The way of the bundle to the repository with the content. */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { FORMAT } from "../src/app-preview/contract.js";
import { branchToPush, pushBundle } from "../src/app-preview/push.js";

test("the bundle has a place for each branch, a clone does not get it, and the same bundle is not pushed again", (context) => {
  const place = mkdtempSync(join(tmpdir(), "mica-push-test-"));
  context.after(() => rmSync(place, { recursive: true, force: true }));
  const [host, bundle, site, clone] = [join(place, "host.git"), join(place, "bundle"), join(place, "site"), join(place, "clone")];
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  const manifest = (format: number) => writeFileSync(join(bundle, "manifest.json"), JSON.stringify({ format }));

  git("init", "--quiet", "--initial-branch=main", site);
  assert.throws(() => branchToPush(site), /no Git repository with a commit/);
  git("-C", site, "-c", "user.name=T", "-c", "user.email=t@example.invalid", "commit", "--quiet", "--allow-empty", "--no-verify", "-m", "Content");
  assert.throws(() => branchToPush(site), /could not read the remote `origin`/);
  git("clone", "--quiet", "--bare", site, host);
  git("-C", host, "branch", "staging");
  git("-C", site, "remote", "add", "origin", host);
  mkdirSync(join(bundle, "server"), { recursive: true });
  writeFileSync(join(bundle, "server/entry.mjs"), "export {};\n");
  manifest(FORMAT);

  assert.equal(branchToPush(site), "main");
  assert.equal(branchToPush(site, "staging"), "staging");
  assert.throws(() => branchToPush(site, "mian"), /has no branch `mian`/);
  assert.throws(() => branchToPush(site, "--upload-pack=touch x"), /is no name of a branch/);
  git("-C", site, "checkout", "--quiet", "--detach");
  assert.throws(() => branchToPush(site), /is on no branch/);

  const first = pushBundle(bundle, site, "main");
  assert.deepEqual([first.ref, first.isNew], ["refs/mica/previews/main", true]);
  assert.deepEqual(pushBundle(bundle, site, "main"), { ...first, isNew: false });
  assert.equal(pushBundle(bundle, site, "staging").ref, "refs/mica/previews/staging");
  assert.equal(git("-C", host, "ls-tree", "-r", "--name-only", first.ref), "manifest.json\nserver/entry.mjs");

  writeFileSync(join(bundle, "server/entry.mjs"), "export const other = true;\n");
  assert.equal(pushBundle(bundle, site, "main").isNew, true);
  assert.equal(git("-C", host, "rev-list", "--count", first.ref), "1");
  assert.equal(git("-C", host, "for-each-ref", "--format=%(refname:short)", "refs/heads"), "main\nstaging");
  assert.equal(git("-C", site, "status", "--porcelain"), "");
  git("clone", "--quiet", host, clone);
  assert.equal(git("-C", clone, "for-each-ref", "refs/mica"), "");

  manifest(FORMAT - 1);
  assert.throws(() => pushBundle(bundle, site, "main"), /Build it again/);
});

test("a host that stops in the middle of a push gets one more try, and then a message", { timeout: 60_000 }, (context) => {
  const place = mkdtempSync(join(tmpdir(), "mica-push-test-"));
  context.after(() => rmSync(place, { recursive: true, force: true }));
  const [host, bundle, site] = [join(place, "host.git"), join(place, "bundle"), join(place, "site")];
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  git("init", "--quiet", "--bare", "--initial-branch=main", host);
  git("init", "--quiet", "--initial-branch=main", site);
  git("-C", site, "remote", "add", "origin", "ssh://host.example/site.git");
  mkdirSync(bundle);
  writeFileSync(join(bundle, "manifest.json"), JSON.stringify({ format: FORMAT }));

  // In place of SSH: it runs Git on the folder of the host. For each `stop` file, one push gets no answer.
  const script = join(place, "ssh.sh").replaceAll("\\", "/");
  writeFileSync(
    script,
    `cd "$(dirname "$0")"
case "$2" in
  *receive-pack*) for stop in stop1 stop2; do if [ -e $stop ]; then rm $stop; exec sleep 30; fi; done; exec git receive-pack host.git ;;
  *) exec git upload-pack host.git ;;
esac
`,
  );
  git("-C", site, "config", "core.sshCommand", `sh '${script}'`);
  git("-C", site, "config", "ssh.variant", "simple");
  const stops = ["stop1", "stop2"].map((name) => join(place, name));
  const limit = 3000;

  writeFileSync(stops[0]!, "");
  const pushed = pushBundle(bundle, site, "main", limit);
  assert.equal(pushed.isNew, true);
  assert.equal(existsSync(stops[0]!), false);
  assert.equal(git("-C", host, "rev-parse", pushed.ref), pushed.commit);

  for (const stop of stops) writeFileSync(stop, "");
  assert.throws(() => pushBundle(bundle, site, "staging", limit), /did not finish the push, also not at the second try/);
  assert.equal(pushBundle(bundle, site, "staging", limit).isNew, true);
});
