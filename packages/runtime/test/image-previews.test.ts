/** The small versions of images that the editor loads in place of the files. */

import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";

import sharp from "sharp";

import { createHarness, uploadPath, type TestHarness } from "./helpers.js";

/** A noisy image, so that the file is not small. */
const photo = (width: number, height: number) => sharp(randomBytes(width * height * 3), { raw: { width, height, channels: 3 } });

describe("image previews", () => {
  let harness: TestHarness;
  const file = (name: string, query = "") => harness.request(`/api/admin/media/file/media/${name}${query}`);
  const imageOf = async (response: Response) => sharp(await response.arrayBuffer()).metadata();

  before(async () => {
    harness = await createHarness();
    const folder = join(harness.contentRoot, "media");
    mkdirSync(folder, { recursive: true });
    const write = (name: string, bytes: Uint8Array | string) => writeFileSync(join(folder, name), bytes);
    write("photo.jpg", await photo(1600, 1000).jpeg({ quality: 90 }).toBuffer());
    write("turned.jpg", await photo(1600, 1000).withMetadata({ orientation: 6 }).jpeg({ quality: 90 }).toBuffer());
    write("icon.png", await photo(40, 40).png().toBuffer());
    write("broken.jpg", Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(100_000)]));
    write("wide.jpg", await photo(6000, 400).jpeg({ quality: 90 }).toBuffer());
    write("tall.png", await photo(100, 18_000).png().toBuffer());
    const frames = await Promise.all([1, 2].map(() => photo(300, 300).png().toBuffer()));
    write("moves.gif", await sharp(frames, { join: { animated: true } }).gif().toBuffer());
    write("track.gpx", `<?xml version="1.0"?><gpx version="1.1">${" ".repeat(100_000)}</gpx>`);
  });
  after(() => harness.close());

  it("gives a smaller WebP in two sizes, and the file itself without a size", async () => {
    const [small, large, full] = await Promise.all([file("photo.jpg", "?preview=small"), file("photo.jpg", "?preview=large"), file("photo.jpg")]);
    assert.equal(small.headers.get("content-type"), "image/webp");
    assert.equal(small.headers.get("content-security-policy"), "sandbox; default-src 'none'");
    const [a, b, c] = await Promise.all([imageOf(small), imageOf(large), imageOf(full)]);
    assert.deepEqual([a.width, a.height, b.width, c.width, c.format], [576, 360, 1200, 1600, "jpeg"]);
  });

  it("turns a photo as the camera notes it", async () => {
    const { width, height } = await imageOf(await file("turned.jpg", "?preview=small"));
    assert.deepEqual([width, height], [480, 768]);
  });

  it("keeps enough pixels of a panorama for a tile, and makes a very tall image as well", async () => {
    const wide = await imageOf(await file("wide.jpg", "?preview=small"));
    assert.deepEqual([wide.width, wide.height], [2400, 160]);
    const tall = await imageOf(await file("tall.png", "?preview=large"));
    assert.deepEqual([tall.format, tall.height], ["webp", 16_000]);
  });

  it("gives a still tile of an animation, and the animation itself in a text", async () => {
    assert.equal((await file("moves.gif", "?preview=small")).headers.get("content-type"), "image/webp");
    assert.equal((await file("moves.gif", "?preview=large")).headers.get("content-type"), "image/gif");
  });

  it("gives the file itself its own validator, so that a browser gets the preview when it is ready", async () => {
    const [full, broken] = await Promise.all([file("broken.jpg"), file("broken.jpg", "?preview=small")]);
    assert.equal(broken.headers.get("etag"), full.headers.get("etag"));
    await Promise.all([full.body?.cancel(), broken.body?.cancel()]);
    const headers = { "if-none-match": broken.headers.get("etag")! };
    assert.equal((await harness.request("/api/admin/media/file/media/broken.jpg?preview=small", { headers })).status, 304);
  });

  it("opens no file for a browser that left", async () => {
    const response = await harness.request("/api/admin/media/file/media/photo.jpg?preview=large", { signal: AbortSignal.abort() });
    assert.deepEqual([response.status, response.body], [408, null]);
  });

  it("counts the requests for files apart from the others", async () => {
    const { limiters } = harness.ctx;
    const counted: string[] = [];
    const checks = [limiters.api.check, limiters.files.check] as const;
    limiters.api.check = (key) => (counted.push("api"), checks[0](key));
    limiters.files.check = (key) => (counted.push("files"), checks[1](key));
    await file("icon.png");
    await harness.request("/api/admin/media");
    [limiters.api.check, limiters.files.check] = checks;
    assert.deepEqual(counted, ["files", "api"]);
  });

  it("gives the file itself when it is small, broken or no image", async () => {
    for (const [name, type] of [["icon.png", "image/png"], ["broken.jpg", "image/jpeg"], ["track.gpx", "application/gpx+xml"]] as const) {
      const response = await file(name, "?preview=small");
      assert.deepEqual([response.status, response.headers.get("content-type")], [200, type], name);
      assert.ok((await response.arrayBuffer()).byteLength > 0);
    }
  });

  it("does not send a preview again that the browser has, and gives the new one after a change", async () => {
    const first = await file("photo.jpg", "?preview=small");
    const etag = first.headers.get("etag")!;
    const again = () => harness.request("/api/admin/media/file/media/photo.jpg?preview=small", { headers: { "if-none-match": etag } });
    assert.equal((await again()).status, 304);
    assert.notEqual((await file("photo.jpg")).headers.get("etag"), etag);
    writeFileSync(join(harness.contentRoot, "media/photo.jpg"), await photo(900, 900).jpeg({ quality: 90 }).toBuffer());
    const next = await again();
    assert.equal(next.status, 200);
    assert.equal((await imageOf(next)).height, 480);
  });

  it("gives no preview for a file that is gone", async () => {
    assert.equal((await file("none.jpg", "?preview=small")).status, 404);
  });
});

describe("the folder of the previews", () => {
  let cache: string;
  let harness: TestHarness;
  const names = () => readdirSync(cache).sort();
  /** The background work is done, or the test fails. */
  const until = async (done: () => boolean) => {
    for (let i = 0; i < 200 && !done(); i += 1) await new Promise((resolve) => setTimeout(resolve, 20));
    assert.ok(done(), `The folder has ${names().join(", ")}`);
  };
  const list = () => harness.request("/api/admin/media");
  const upload = async (name: string, bytes: Uint8Array) => {
    const response = await harness.request(uploadPath(name, { folder: "media" }), { method: "POST", body: bytes });
    return ((await response.json()) as { items: Array<{ path: string }> }).items[0]!.path;
  };

  before(async () => {
    cache = mkdtempSync(join(tmpdir(), "mica-image-previews-"));
    harness = await createHarness({}, { preview: { previewDirectory: cache } });
    mkdirSync(join(harness.contentRoot, "media"));
  });
  after(async () => {
    await harness.close();
    rmSync(cache, { recursive: true, force: true });
  });

  it("gets the preview of an upload before a browser asks for it, and gives this one", async () => {
    const path = await upload("photo.jpg", await photo(1000, 800).jpeg({ quality: 90 }).toBuffer());
    // An empty file says that the preview is in work.
    const finished = () => names().find((name) => name.endsWith("-small.webp") && statSync(join(cache, name)).size > 0);
    await until(() => finished() !== undefined);
    const name = finished();
    // Another image in its place shows that the route reads the folder.
    writeFileSync(join(cache, name!), await photo(7, 7).webp().toBuffer());
    const response = await harness.request(`/api/admin/media/file${path}?preview=small`);
    assert.equal((await sharp(await response.arrayBuffer()).metadata()).width, 7);
  });

  it("gets the previews of files that came through Git, and loses those of files that are gone", async () => {
    const [old] = names();
    rmSync(join(harness.contentRoot, "media/photo.jpg"));
    for (const name of ["one.jpg", "two.jpg"]) writeFileSync(join(harness.contentRoot, "media", name), await photo(900, 600).jpeg({ quality: 90 }).toBuffer());
    // Asked again: a run that already goes on does not see these files.
    await until(() => (list(), names().length === 2 && !names().includes(old!)));
  });

  it("does not try an image again that has no preview", async () => {
    const damaged = join(harness.contentRoot, "media/damaged.jpg");
    writeFileSync(damaged, Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(100_000)]));
    await until(() => (list(), names().length === 3));
    assert.equal(names().filter((name) => readFileSync(join(cache, name)).length === 0).length, 1);
    assert.equal((await harness.request("/api/admin/media/file/media/damaged.jpg?preview=small")).headers.get("content-type"), "image/jpeg");
    rmSync(damaged);
    await until(() => (harness.ctx.services.imagePreviews.prepare(), names().length === 2));
  });

  it("does no work again for a preview that is there, also after a restart", async () => {
    const [name] = names();
    writeFileSync(join(cache, name!), "kept");
    harness.ctx.services.imagePreviews.prepare();
    writeFileSync(join(harness.contentRoot, "media/three.jpg"), await photo(900, 600).jpeg({ quality: 90 }).toBuffer());
    await until(() => (harness.ctx.services.imagePreviews.prepare(), names().length === 3));
    assert.equal(readFileSync(join(cache, name!), "utf8"), "kept");
  });

  it("gives previews when the folder cannot be written", async () => {
    const blocked = join(cache, "file");
    writeFileSync(blocked, "");
    const other = await createHarness({}, { preview: { previewDirectory: join(blocked, "folder") } });
    try {
      mkdirSync(join(other.contentRoot, "media"));
      writeFileSync(join(other.contentRoot, "media/a.jpg"), await photo(900, 600).jpeg({ quality: 90 }).toBuffer());
      assert.equal((await other.request("/api/admin/media/file/media/a.jpg?preview=small")).headers.get("content-type"), "image/webp");
    } finally {
      await other.close();
    }
  });
});
