import { MEDIA } from "./contract.js";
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

let others: ReadonlyMap<string, unknown> = new Map();
/** Astro asks for `../../media/a.jpg?…importer=content/…/index.json`. */
export const images = {
  /** Takes Astro's own images: the ones of the collections that Mica does not edit are in the bundle. */
  beside(own: ReadonlyMap<string, unknown>) {
    others = own;
    return images;
  },
  get(id: string): unknown {
    const [src = "", query] = id.split("?");
    const file = posix.join(posix.dirname(new URLSearchParams(query).get("importer") ?? ""), src);
    const size = sizes.get(file);
    if (!size) return others.get(id);
    return { src: MEDIA + file.split("/").map(encodeURIComponent).join("/"), ...size };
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
