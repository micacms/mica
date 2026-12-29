import { posix } from "./node-path.js";

export interface Size {
  width: number;
  height: number;
  format: string;
}

/** The collections, as Astro's store holds them. The renderer fills this map. */
export const store = new Map<string, Map<string, unknown>>();
/** The size of each image of the content, by its path in the project. */
export const sizes = new Map<string, Size>();
/** The address of an image of the content. The app makes it as large as the page needs it. */
export const MEDIA = "/_media/";

/** Astro asks for `../../media/a.jpg?…importer=content/…/index.json`. */
export const images = {
  get(id: string): (Size & { src: string }) | undefined {
    const [src = "", query] = id.split("?");
    const file = posix.join(posix.dirname(new URLSearchParams(query).get("importer") ?? ""), src);
    const size = sizes.get(file);
    return size && { src: MEDIA + file.split("/").map(encodeURIComponent).join("/"), ...size };
  },
};
