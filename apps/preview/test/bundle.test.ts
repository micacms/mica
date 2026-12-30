/** The preview from a bundle, over HTTP, with a small bundle that is written by hand. */

import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";

import { FORMAT, type Changes } from "@micacms/astro/app-preview/contract";
import sharp from "sharp";

// The threads run the built server: `node` cannot start one from TypeScript with `tsx`.
import { bundlePreview, type BundlePreview } from "../dist/bundle/server.js";

const RENDERER = `
let files;
const text = (path) => new TextDecoder().decode(micaHost.read("/site/" + path));
export const open = async (content) => {
  files = { ...content.files };
  if (files["theme.json"]?.includes("stops")) throw new Error("This content stops the templates.");
  return files["theme.json"] === "{" ? ["theme.json is not valid."] : [];
};
export const change = async (changes) => void Object.assign(files, changes);
export const fixedPages = () => ["/", ..."TEMPLATE" === "sixth" ? ["/never"] : "TEMPLATE" === "fifth" ? ["/slow/1", "/slow/2", "/slow/3", "/slow/4", "/slow/5"] : []];
export const render = async (path) => {
  if (path === "/never/") for (;;);
  if (path.startsWith("/slow/")) await new Promise((done) => setTimeout(done, 500));
  if (path === "/waits/") await new Promise(() => {});
  if (path === "/broken/") throw new Error("The template says <no>.");
  if (path === "/outside/") return { status: 200, type: "text/plain", text: String(micaHost.read("/site/../../secret.txt")) };
  if (path === "/data.json") return { status: 200, type: "application/json", text: text("content/theme.json") };
  if (path === "/") return { status: 200, type: "text/html", text: "<!doctype html><html lang=en><body>TEMPLATE " + files["theme.json"] + "</body></html>" };
  return { status: 404, type: "text/html", text: "" };
};
`;

describe("the preview from a bundle", () => {
  const volume = mkdtempSync(join(tmpdir(), "mica-volume-"));
  const content = join(volume, "repository/site/content");
  const said: string[] = [];
  const states: string[] = [];
  let preview: BundlePreview;

  /** As Mica saves: another file first, which then gets the name. */
  const save = (path: string, bytes: string | Buffer): void => {
    const file = join(content, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(`${file}.mica-1-1`, bytes);
    renameSync(`${file}.mica-1-1`, file);
  };
  /** As Mica puts a bundle on its volume. */
  const bundle = (digit: string, template: string, format = FORMAT, before: string | null = null): string => {
    const commit = digit.repeat(40), folder = join(volume, "preview", commit);
    mkdirSync(join(folder, "server"), { recursive: true });
    mkdirSync(join(folder, "client/_astro"), { recursive: true });
    writeFileSync(join(folder, "server/entry.mjs"), RENDERER.replaceAll("TEMPLATE", template));
    writeFileSync(join(folder, `client/_astro/${digit}.css`), "body{}");
    writeFileSync(join(folder, "client/film.mp4"), "0123456789");
    writeFileSync(join(folder, "others.txt"), "[]");
    writeFileSync(join(folder, "manifest.json"), JSON.stringify({ format, entry: "entry.mjs", root: "content", site: "", hosts: ["https://tiles.example.com"], model: "", astro: "", problems: [] }));
    writeFileSync(join(volume, "preview/current.json.tmp"), JSON.stringify({ commit, before }));
    renameSync(join(volume, "preview/current.json.tmp"), join(volume, "preview/current.json"));
    return commit;
  };
  const get = (path: string, headers: Record<string, string> = {}, method = "GET") => fetch(`http://127.0.0.1:${preview.port}${path}`, { headers, method });
  const start = async (): Promise<void> => {
    preview = await bundlePreview({
      volume, content, editors: ["https://cms.example.com"], port: 0, say: (text) => void said.push(text),
      board: { set: (state, reason) => void states.push(reason ? `${state}: ${reason}` : state), commit: () => {} },
      times: { look: 200, pause: 10, calm: 50, asks: 10, rest: 20, hold: 300, pageLimit: 1500, startLimit: 5000, retry: 300 },
    });
    await until(async () => (await get("/", {}, "HEAD")).status === 200);
  };
  const versionOf = async (): Promise<string> => /data-mica-version="([^"]+)"/.exec(await (await get("/")).text())![1]!;
  const changes = async (since: string): Promise<Changes> => (await get(`/_mica/changes?since=${since}`)).json() as Promise<Changes>;
  /** As an open page: it asks again until there is something new, however slow the computer is. */
  const next = async (since: string): Promise<Changes> => {
    for (const end = Date.now() + 10_000; ; ) {
      const now = await changes(since);
      if (now.version !== since) return now;
      assert.ok(Date.now() < end, `No change came. ${said.join("\n")}`);
    }
  };
  const until = async (test: () => unknown): Promise<void> => {
    for (const end = Date.now() + 10_000; !(await test()); await new Promise((done) => setTimeout(done, 20))) assert.ok(Date.now() < end, `It never came. ${said.join("\n")}`);
  };

  before(async () => {
    save(".mica/schema.json", "{}");
    save("theme.json", "red");
    save("media/one photo.png", await sharp({ create: { width: 40, height: 20, channels: 3, background: "red" } }).png().toBuffer());
    writeFileSync(join(volume, "secret.txt"), "a secret");
    bundle("a", "first");
    await start();
  });
  after(async () => {
    await preview.close();
    rmSync(volume, { recursive: true, force: true });
  });

  it("makes a page with its version, the editor's origin and only the hosts that the website names", async () => {
    const answer = await get("/");
    const text = await answer.text();
    assert.match(text, /<html data-mica-version="a{12}-[\w-]+" data-mica-editors="https:\/\/cms\.example\.com" lang=en><body>first red/);
    assert.match(answer.headers.get("content-security-policy")!, /^default-src 'self' [^;]* https:\/\/tiles\.example\.com; form-action 'none'$/);
    assert.equal(answer.headers.get("cache-control"), "no-store");
    assert.equal((await get("/nothing/")).status, 404);
    assert.equal((await get("/", {}, "POST")).status, 405);
    assert.equal(await (await get("/data.json")).text(), "red");
  });

  it("gives the files of the bundle, also in parts, and nothing beside them", async () => {
    assert.equal((await get("/_astro/a.css")).headers.get("content-type"), "text/css; charset=utf-8");
    const part = await get("/film.mp4", { range: "bytes=2-4" });
    assert.deepEqual([part.status, part.headers.get("content-range"), await part.text()], [206, "bytes 2-4/10", "234"]);
    assert.equal(await (await get("/film.mp4", { range: "bytes=-3" })).text(), "789");
    assert.equal((await get("/film.mp4", { range: "bytes=20-" })).status, 416);
    for (const path of ["/..%2f..%2fcurrent.json", "/%2e%2e/manifest.json", "/_media/content/..%2f..%2f..%2fsecret.txt", "/_media/content/.mica/schema.json"]) assert.equal((await get(path)).status, 404, path);
    assert.equal((await get("/%ff")).status, 400);
    assert.equal(await (await get("/outside/")).text(), "null");
  });

  it("makes a picture as small as the page needs it", async () => {
    const answer = await get("/_media/content/media/one%20photo.png?w=10");
    assert.equal(answer.headers.get("content-type"), "image/webp");
    assert.equal((await sharp(Buffer.from(await answer.arrayBuffer())).metadata()).width, 10);
    assert.equal((await get("/_media/content/theme.json?w=10")).status, 404);
  });

  it("tells an open page what changed, by the path from the project", async () => {
    const first = await versionOf();
    const waits = next(first);
    save("theme.json", "blue");
    const now = await waits;
    assert.deepEqual(now.changed, ["content/theme.json"]);
    assert.match(await (await get("/")).text(), /first blue/);
    // Without a change, the answer comes after a while, with the same version.
    assert.deepEqual(await changes(now.version), { version: now.version, changed: [] });
    save("media/one photo.png", await sharp({ create: { width: 60, height: 20, channels: 3, background: "blue" } }).png().toBuffer());
    assert.deepEqual((await next(now.version)).changed, ["content/media/one photo.png"]);
    assert.equal((await changes("another-process-1")).changed, null);
  });

  it("shows the error of a template, and ends one that never answers", async () => {
    const broken = await get("/broken/");
    assert.equal(broken.status, 500);
    assert.match(await broken.text(), /The template says &lt;no>\./);
    for (const path of ["/never/", "/waits/"]) {
      const stuck = await get(path);
      assert.equal(stuck.status, 500);
      assert.match(await stuck.text(), /did not answer within 1\.5 s/);
      await until(async () => (await get("/")).status === 200);
    }
    save("theme.json", "green");
    await until(async () => (await (await get("/")).text()).includes("first green"));
  });

  it("keeps the pages when the new content stops the templates, and tries again", async () => {
    save("theme.json", "stops");
    await until(() => said.some((text) => text.includes("This content stops the templates")));
    const failures = () => said.filter((text) => text.includes("This content stops the templates")).length;
    assert.match(await (await get("/")).text(), /first green/);
    const count = failures();
    await until(() => failures() > count);
    save("theme.json", "yellow");
    await until(async () => (await (await get("/")).text()).includes("first yellow"));
  });

  it("takes over new templates: an open page loads again, and still finds the scripts of before", async () => {
    const old = await versionOf();
    const waits = next(old);
    bundle("b", "second");
    const now = await waits;
    assert.equal(now.changed, null);
    assert.match(now.version, /^b{12}-/);
    assert.match(await (await get("/")).text(), /second yellow/);
    assert.deepEqual([(await get("/_astro/a.css")).status, (await get("/_astro/b.css")).status], [200, 200]);
  });

  it("keeps the templates when the new ones are for another version of Mica, and says what to do", async () => {
    bundle("c", "third", FORMAT + 1);
    await until(() => said.some((text) => /newer Mica than this preview\. Update the images/.test(text)));
    assert.match(await (await get("/")).text(), /second yellow/);
    // The drafts go on with the templates before.
    save("theme.json", "pink");
    await until(async () => (await (await get("/")).text()).includes("second pink"));
    bundle("d", "fourth");
    await until(async () => (await (await get("/")).text()).includes("fourth pink"));
    assert.ok(!states.some((state) => state.startsWith("failed")), states.join(", "));
  });

  it("starts with the templates before when the newest ones do not start", async () => {
    await preview.close();
    bundle("c", "third", FORMAT + 1, "d".repeat(40));
    await start();
    assert.match(await (await get("/")).text(), /fourth pink/);
  });

  it("says that there are no templates once Mica ended its first sync, and takes the first ones by itself", async () => {
    const other = mkdtempSync(join(tmpdir(), "mica-volume-"));
    const reasons: string[] = [], told: string[] = [];
    mkdirSync(join(other, "content/.mica"), { recursive: true });
    writeFileSync(join(other, "content/.mica/schema.json"), "{}");
    const lease = (fields: object): void => writeFileSync(join(other, "lease.json"), JSON.stringify({ at: Date.now(), ...fields }));
    lease({});
    const one = await bundlePreview({
      volume: other, content: join(other, "content"), editors: [], port: 0, say: (text) => void told.push(text),
      board: { set: (state, reason) => void reasons.push(`${state}: ${reason}`), commit: () => {} },
      times: { look: 50, pause: 10, startLimit: 5000 },
    });
    const page = async (): Promise<string> => (await fetch(`http://127.0.0.1:${one.port}/`)).text();
    try {
      await until(() => reasons.at(-1) === "waiting: The preview waits for the templates of the website.");
      assert.match(await page(), /The preview is starting\./);
      // A Mica that stopped long ago, and a lease that is not written to its end.
      lease({ at: Date.now() - 31_000, syncedAt: Date.now() - 60_000 });
      await new Promise((done) => setTimeout(done, 150));
      writeFileSync(join(other, "lease.json"), "{ half");
      await new Promise((done) => setTimeout(done, 150));
      assert.ok(!reasons.some((reason) => reason.startsWith("failed")), reasons.join(", "));
      lease({ syncedAt: Date.now() });
      await until(() => /^failed: Mica has no templates for the preview yet\./.test(reasons.at(-1)!));
      assert.match(await page(), /no templates for the preview yet.*`mica preview push`/);
      await new Promise((done) => setTimeout(done, 150));
      assert.equal(told.length, 1, told.join("\n"));
      cpSync(join(volume, "preview"), join(other, "preview"), { recursive: true });
      writeFileSync(join(other, "preview/current.json"), JSON.stringify({ commit: "b".repeat(40) }));
      await until(() => reasons.at(-1)!.startsWith("running"));
    } finally {
      await one.close();
      rmSync(other, { recursive: true, force: true });
    }
  });

  it("makes the first pages of new templates once, however long all of them take, and not again when one never ends", async () => {
    const thatSay = (part: string) => said.filter((text) => text.includes(part)).length;
    const [ended, warmed] = [thatSay("did not answer"), thatSay("The first pages are ready")];
    // Five pages of 0.5 s, with a limit of 1.5 s without any sign.
    bundle("e", "fifth");
    await until(() => thatSay("The first pages are ready") > warmed);
    assert.equal(thatSay("did not answer"), ended);
    bundle("f", "sixth");
    await until(() => thatSay("did not answer") > ended);
    await until(async () => (await get("/")).status === 200);
    await new Promise((done) => setTimeout(done, 2500));
    assert.equal(thatSay("did not answer"), ended + 1);
    assert.match(await (await get("/")).text(), /sixth pink/);
  });
});
