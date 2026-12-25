/**
 * Admin media routes. Media is files in the content repository. An upload is
 * written on its own, before the entry save, because the editor needs its path
 * first. A delete is a pending change like any other, and is refused while
 * something uses the file. A move corrects the paths where the file is used.
 */

import { contentPath, ContentPathError } from "@micacms/core/internal";
import { Hono } from "hono";
import { z } from "zod";

import { badRequest, notFound } from "../lib/errors.js";
import { acceptFromQuery, isImageType } from "../lib/file-type.js";
import { editorOf, type Env } from "../http.js";
import { deleteMedia } from "../services/media-delete.js";
import { moveMedia } from "../services/media-move.js";
import { previewSize } from "../services/image-previews.js";
import { replaceMedia, storeUpload } from "../services/upload.js";

/** A folder with all its files is one change. */
const MAX_FILES = 10_000;
const tooMany = `Mica changes at most ${MAX_FILES.toLocaleString("en")} files at once.`;
const path = z.string().min(1);
const deleteSchema = z.object({ paths: z.array(path).min(1).max(MAX_FILES, tooMany) });
const moveSchema = z.object({ moves: z.array(z.object({ from: path, to: path })).min(1).max(MAX_FILES, tooMany) });
/** What to say about a body that does not fit: too many files, or another form. */
const refusal = (error: z.ZodError, expected: string) => badRequest(error.issues.some((issue) => issue.code === "too_big") ? tooMany : expected);

/** The paths as a media field holds them, or a 400 for one that leaves the content root. */
function cleanPaths(paths: string[]): string[] {
  try {
    return [...new Set(paths.map((path) => `/${contentPath(path)}`))];
  } catch (error) {
    if (error instanceof ContentPathError) throw badRequest(error.message);
    throw error;
  }
}

export function adminMediaRoutes(): Hono<Env> {
  const app = new Hono<Env>();

  app.get("/", async (c) => {
    const { media, imagePreviews } = c.get("ctx").services;
    // Files can arrive through Git at any time, such as with a sync.
    imagePreviews.prepare();
    return c.json({ items: await media.list() });
  });

  /** One file with its dimensions: the list leaves them out, so that it reads no file. */
  app.get("/info", async (c) => {
    const { media } = c.get("ctx").services;
    const [path] = cleanPaths([c.req.query("path") ?? ""]);
    const found = await media.info(path!);
    if (!found) throw notFound("No such file.");
    return c.json(found);
  });

  /** Where all files are used. A file has the positions of its users in `referrers`: many files have the same user. */
  app.get("/usage", async (c) => {
    const { uses, alts, unreadable } = await c.get("ctx").services.content.mediaUses();
    const positions = new Map([...new Set([...uses.values()].flatMap((users) => [...users]))].map((referrer, index) => [referrer, index]));
    return c.json({
      referrers: [...positions.keys()],
      uses: Object.fromEntries([...uses].map(([file, users]) => [file, [...users].map((user) => positions.get(user)!)])),
      alts: Object.fromEntries([...alts].map(([file, texts]) => [file, [...texts]])),
      unreadable,
    });
  });

  /** Moves or renames files, and corrects the paths where they are used. */
  app.post("/move", async (c) => {
    const ctx = c.get("ctx");
    const parsed = moveSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) throw refusal(parsed.error, "Expected a list of moves, each with the old and the new path.");
    const result = await moveMedia(ctx, parsed.data.moves);
    ctx.logger.info("Moved media", { files: result.moved.length, first: result.moved[0], documents: result.documents, editor: editorOf(c) });
    return c.json(result);
  });

  app.post("/delete", async (c) => {
    const ctx = c.get("ctx");
    const parsed = deleteSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) throw refusal(parsed.error, "Expected a list of file paths.");
    const paths = cleanPaths(parsed.data.paths);
    await deleteMedia(ctx, paths);
    ctx.logger.info("Deleted media", { paths, editor: editorOf(c) });
    return c.json({ deleted: paths });
  });

  /**
   * One file for each request, as the request body; the rest is in the query.
   * The body streams to disk, so no upload is held in memory.
   */
  app.post("/", async (c) => {
    const ctx = c.get("ctx");
    const body = c.req.raw.body;
    if (!body) throw badRequest("No file was uploaded.");

    const name = c.req.query("name") ?? "upload";
    const length = Number(c.req.header("content-length"));
    const size = Number.isFinite(length) ? { size: length } : {};
    const replaces = c.req.query("replace");
    if (replaces !== undefined) {
      const file = await replaceMedia(ctx, replaces, { body, name, ...size });
      ctx.logger.info("Replaced media", { path: replaces, by: file.path, editor: editorOf(c) });
      return c.json({ items: [file] }, 201);
    }

    const accept = acceptFromQuery(c.req.query("accept"));
    if (accept === null) throw badRequest("The upload names a file type that Mica does not know.");
    const folder = c.req.query("folder");
    const ownFolder = c.req.query("ownFolder");

    const file = await storeUpload(ctx, {
      body,
      name,
      ...size,
      ...(folder !== undefined ? { folder } : {}),
      ...(ownFolder !== undefined ? { ownFolder } : {}),
      accept,
    });

    return c.json({ items: [file] }, 201);
  });

  /**
   * Serves a file to the editor, behind the admin gate, and with `?preview=small`
   * or `large` a smaller version of an image. The site build reads the
   * repository, not this route.
   */
  app.get("/file/*", async (c) => {
    const { media, imagePreviews } = c.get("ctx").services;
    // Only the route's own prefix: a collection named `file` has `…/file/…` in its paths too.
    const mediaPath = c.req.path.slice(c.req.path.indexOf("/file/") + "/file/".length);

    let decoded: string;
    try {
      decoded = decodeURIComponent(mediaPath);
    } catch {
      throw badRequest("The file path is not valid.");
    }

    // A weak validator from size and last change: an unchanged file is not sent again.
    const info = await media.stat(decoded);
    if (!info) throw notFound("No such file.");
    // The 304's headers replace the stored ones, so the sandbox goes with it.
    const headers = (etag: string) => ({ etag, "cache-control": "private, no-cache", "content-security-policy": "sandbox; default-src 'none'" });
    const known = c.req.header("if-none-match");

    const size = previewSize(c.req.query("preview"));
    if (size) {
      const etag = imagePreviews.etag(decoded, info, size);
      if (known === etag) return c.body(null, 304, headers(etag));
      const preview = await imagePreviews.get(decoded, info, size, c.req.raw.signal);
      if (preview) return c.body(new Uint8Array(preview), 200, { "content-type": "image/webp", ...headers(etag) });
      // The browser left while it waited: nobody would close a file that is opened now.
      if (c.req.raw.signal.aborted) return c.body(null, 408);
    }

    const etag = `W/"${info.size.toString(36)}-${Date.parse(info.modifiedAt).toString(36)}"`;
    if (known === etag) return c.body(null, 304, headers(etag));

    const found = await media.read(decoded);
    if (!found) throw notFound("No such file.");

    return c.body(found.stream, 200, {
      // Text without a charset is decoded by guessing; the repository's text is UTF-8.
      "content-type": found.mimeType.startsWith("text/") ? `${found.mimeType}; charset=utf-8` : found.mimeType,
      // A file opened directly runs nothing and reaches nothing on this origin.
      ...headers(etag),
      // An image is shown as a preview; anything else is downloaded, never rendered here.
      ...(isImageType(found.mimeType) ? {} : { "content-disposition": "attachment" }),
    });
  });

  return app;
}
