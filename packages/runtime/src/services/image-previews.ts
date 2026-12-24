/**
 * Small versions of the images, for the lists and the text of the editor. The
 * website never gets one: Astro makes its own images at build time.
 *
 * Mica makes the small preview of a photo when it arrives, and in the background
 * for the photos that came through Git. A preview that is not ready is made when
 * a browser asks for it. They are files in a cache folder outside the
 * repository: to delete it loses nothing.
 */

import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { contentPath } from "@micacms/core/internal";
import type Sharp from "sharp";

import { isImageType } from "../lib/file-type.js";
import type { Logger } from "../lib/logger.js";
import { createMutex } from "../workspace/locks.js";
import type { MediaService } from "./media.js";

/** Pixels: a tile in a list, and an image in a text. An image fills this box, so that a panorama is sharp too, up to `longest`. WebP permits 16,383. */
const SIZES = {
  small: { width: 480, height: 360, longest: 2400 },
  large: { width: 1200, height: 0, longest: 16_000 },
} as const;
export type PreviewSize = keyof typeof SIZES;
const QUALITY = 72;
/** Part of each name: change it with the sizes or the quality, so that no old preview is used. */
const FORMAT = 1;

export const previewSize = (value: string | undefined): PreviewSize | null => (value === "small" || value === "large" ? value : null);

/** A smaller file is its own preview. */
const MIN_BYTES = 64 * 1024;
/** The whole file is in memory. An upload has a limit of its own, but a file from Git has none. */
const MAX_BYTES = 40 * 1024 * 1024;
/** A JPEG is made smaller while it is read. Other images are in memory in full size, and an AVIF or 16-bit image needs twice as much for each pixel. */
const MAX_PIXELS = { jpeg: 100_000_000, other: 30_000_000, heavy: 13_000_000 };

/** What tells one version of a file from another. */
interface FileVersion {
  size: number;
  modifiedAt: string;
}

export interface ImagePreviewsDeps {
  media: Pick<MediaService, "list" | "read" | "stat">;
  logger: Logger;
  /** The cache folder. Without it, nothing is kept or prepared. */
  directory?: string | undefined;
}

export function createImagePreviews({ media, logger, directory }: ImagePreviewsDeps) {
  /** One at a time: a decoded photo needs much memory. A browser then waits for one photo of the background work at most. */
  const one = createMutex();
  /** Images without a preview: damaged, or too large. In the folder, they have an empty file. Not tried again until the file changes. */
  const without = new Set<string>();
  /** The preview in work. */
  let making: string | null = null;
  let stopped = false;
  let writable = true;

  /** `/media/a.jpg` and `media/a.jpg` are one file. */
  const nameOf = (file: string, version: FileVersion, size: PreviewSize): string =>
    `${createHash("sha256").update(JSON.stringify([FORMAT, contentPath(file), version.size, version.modifiedAt])).digest("hex").slice(0, 40)}-${size}.webp`;

  /** Loaded with the first preview. Null on a platform that `sharp` does not support. */
  let library: Promise<typeof Sharp | null> | undefined;
  const loadSharp = () =>
    (library ??= import("sharp").then(
      ({ default: sharp }) => {
        sharp.cache(false);
        sharp.concurrency(1);
        return sharp;
      },
      (error: unknown) => {
        logger.warn("Mica cannot make image previews on this platform, so the editor loads the full images", { error: String(error) });
        return null;
      },
    ));

  const stored = async (name: string): Promise<Uint8Array | null> => (directory ? readFile(path.join(directory, name)).catch(() => null) : null);

  const store = async (name: string, bytes: Uint8Array): Promise<void> => {
    if (!directory || !writable) return;
    const temporary = path.join(directory, `${name}.${process.pid}.tmp`);
    try {
      await mkdir(directory, { recursive: true });
      await writeFile(temporary, bytes);
      await rename(temporary, path.join(directory, name));
    } catch (error) {
      writable = false;
      for (const left of [temporary, path.join(directory, name)]) await rm(left, { force: true }).catch(() => {});
      logger.warn("Mica cannot keep image previews, so it makes them again each time", { directory, error: String(error) });
    }
  };

  const make = async (file: string, name: string, size: PreviewSize): Promise<Uint8Array | null> => {
    const sharp = await loadSharp();
    const found = sharp && (await media.read(file));
    if (!found) return null;
    if (!isImageType(found.mimeType)) {
      await found.stream.cancel();
      return null;
    }
    const source = await new Response(found.stream).arrayBuffer();
    // Stays when the process does not survive the image, so that the next start does not try it again.
    await store(name, new Uint8Array());
    const { format, isProgressive, depth, pages, autoOrient } = await sharp(source).metadata();
    // In a text, an animation must move.
    if (size === "large" && (pages ?? 1) > 1) return null;
    const heavy = format === "heif" || depth !== "uchar";
    const limitInputPixels = format === "jpeg" && !isProgressive ? MAX_PIXELS.jpeg : heavy ? MAX_PIXELS.heavy : MAX_PIXELS.other;
    const { width, height, longest } = SIZES[size];
    const scale = Math.min(1, Math.max(width / autoOrient.width, height / autoOrient.height), longest / Math.max(autoOrient.width, autoOrient.height));
    const pixels = (length: number) => Math.max(1, Math.round(length * scale));
    return (
      sharp(source, { limitInputPixels })
        // The camera's note on how the photo was held.
        .autoOrient()
        .resize({ width: pixels(autoOrient.width), height: pixels(autoOrient.height), fit: "fill" })
        .webp({ quality: QUALITY })
        .toBuffer()
    );
  };

  /**
   * The preview of an image as WebP, or null when the file itself must do: it is small, is no image, cannot be read, or
   * is very large. `signal`: the browser no longer waits.
   */
  const get = async (file: string, version: FileVersion, size: PreviewSize, signal?: AbortSignal): Promise<Uint8Array | null> => {
    const name = nameOf(file, version, size);
    if (version.size < MIN_BYTES || version.size > MAX_BYTES || without.has(name)) return null;
    // A preview that is ready does not wait for the others.
    const ready = await stored(name);
    if (ready?.length) return ready;
    if (ready && making !== name) return null;
    return one.run(async () => {
      if (signal?.aborted || stopped) return null;
      const made = await stored(name);
      if (made) return made.length > 0 ? made : null;
      making = name;
      try {
        const bytes = await make(file, name, size);
        if (bytes) await store(name, bytes);
        else without.add(name);
        return bytes;
      } catch (error) {
        without.add(name);
        logger.debug("No preview for an image", { path: file, error: String(error) });
        return null;
      } finally {
        making = null;
      }
    });
  };

  let preparing: Promise<void> | null = null;

  /** The small preview of each image that has none yet. Deletes the previews of files that are gone or changed. */
  const prepareAll = async (): Promise<void> => {
    if (!directory || !(await loadSharp())) return;
    const ready = new Set(await readdir(directory).catch(() => []));
    const current = new Set<string>();
    let count = 0;
    for (const { path: file, mimeType } of await media.list()) {
      const version = isImageType(mimeType) ? await media.stat(file) : null;
      if (stopped || !writable) return;
      if (!version) continue;
      const small = nameOf(file, version, "small");
      current.add(small).add(nameOf(file, version, "large"));
      if (!ready.has(small) && (await get(file, version, "small"))) count += 1;
    }
    for (const name of ready) if (name.endsWith(".webp") && !current.has(name)) await rm(path.join(directory, name), { force: true });
    if (count > 0) logger.info("Prepared image previews", { count });
  };

  return {
    get,

    /** The validator of a preview. The file itself has another one, so that a browser asks again for a preview that was not ready. */
    etag: (file: string, version: FileVersion, size: PreviewSize): string => `W/"${nameOf(file, version, size)}"`,

    /** Makes the previews that are missing, in the background. Calls at the same time share one run. */
    prepare(): void {
      preparing ??= prepareAll()
        .catch((error: unknown) => logger.warn("The preparation of image previews failed", { error: String(error) }))
        .finally(() => {
          preparing = null;
        });
    },

    /** Makes the preview of one new file, in the background. */
    async add(file: string): Promise<void> {
      const version = directory ? await media.stat(file) : null;
      if (version) await get(file, version, "small");
    },

    /** Finishes the preview in work, and starts no other. */
    async stop(): Promise<void> {
      stopped = true;
      await one.run(async () => {});
    },
  };
}

export type ImagePreviews = ReturnType<typeof createImagePreviews>;
