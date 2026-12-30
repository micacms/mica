/** The sizes of images, as Astro counts them. */

export type ImageSize = [width: number, height: number, format: string];
export type Sharp = (file: string) => { metadata(): Promise<{ width?: number; height?: number; format?: string; orientation?: number }> };

export const isImage = (path: string): boolean => /\.(jpe?g|png|webp|avif|gif|svg|tiff?)$/i.test(path);

/** Null for a file that is no image, such as the pointer of one in Git LFS. */
export async function sizeOf(sharp: Sharp, file: string): Promise<ImageSize | null> {
  try {
    const { width, height, format, orientation = 1 } = await sharp(file).metadata();
    if (!width || !height || !format) return null;
    // A photo from a phone can lie on its side.
    return orientation > 4 ? [height, width, format] : [width, height, format];
  } catch {
    return null;
  }
}
