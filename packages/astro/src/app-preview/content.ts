import "./host.js";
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

/** The renderer sets how a text gets its marks. */
export const marks = { add: (data: unknown, _path: string): unknown => data };

/** A JSON file of the content that code imports, by its path in the project: as it is now, and not as it was in the build. */
export function imported(path: string): unknown {
  const bytes = micaHost.read(`/site/${path}`);
  if (!bytes) throw new Error(`The content has no file ${path}.`);
  return marks.add(JSON.parse(new TextDecoder().decode(bytes)), path);
}
