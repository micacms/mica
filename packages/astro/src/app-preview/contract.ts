/**
 * What a bundle and the program that runs it agree on: the build of the website, Mica's iPhone app and Mica's server
 * can have different versions. Raise `FORMAT` with each change here that an older or a newer one does not understand:
 * - the files of the bundle: `manifest.json`, `sizes.json`, `others.txt`, and the folders `server`, `client`, `files`;
 * - `Renderer`, what the start of the renderer exports, and `Host`, what it needs around it (`globalThis.micaHost`);
 * - the addresses `MEDIA` and `IMPORTED`, which the host answers;
 * - `window.micaPage` and the messages `ready` and `select` of the script in each page (`page.ts`), for the app;
 * - the attributes `VERSION` and `EDITORS`, and the answers at `CHANGES`, of a page that a server gives (`follow.ts`);
 * - the place of the bundle in a repository (`previewRefOf` in `@micacms/core/internal`).
 */

/** The form of the bundle. A host takes the ones that it knows, and refuses any other before it reads more of the manifest. */
export const FORMAT = 2;

/** An image of the content, as large as the page needs it: `/_media/<path from the project>?w=…`. */
export const MEDIA = "/_media/";
/** A JSON file of the content that a script of a page imports, as a module: `/_mica/<path from the project>.js`. */
export const IMPORTED = "/_mica/";

/** On `<html>`, from a server: the version of the content that the page shows, and the origins of the editor, with commas between them. */
export const VERSION = "data-mica-version", EDITORS = "data-mica-editors";
/** `<address>?since=<version>`: a server answers with `Changes` when there is another version, or after a while. */
export const CHANGES = "/_mica/changes";
export interface Changes {
  version: string;
  /** The files of the content that changed since then, by their path from the project. `null`: the page must load again. */
  changed: string[] | null;
}

export interface Manifest {
  format: number;
  /** The file in `server/` that starts the renderer. */
  entry: string;
  /** The content root, from the project. */
  root: string;
  site: string;
  hosts: string[];
  /** The hash of the model that the templates were made for. */
  model: string;
  /** The version of Astro. */
  astro: string;
  /** The paths in `files/`, from the project: a host that cannot look into a folder needs the names. */
  files: string[];
  /** The pages that do not work, one for each route, with the reason. */
  problems: string[];
}

/** What the renderer takes at its start. */
export interface Content {
  /** The texts of the content, by their path from its root. */
  files: Record<string, string>;
  /** The paths of all its files. */
  list: string[];
  sizes: Record<string, [width: number, height: number, format: string]>;
  /** The collections that Mica does not edit: `others.txt`. */
  others: string;
  /** Without the marks for a tap on the page: the page is then as in a build. */
  plain?: boolean;
  /** Leaves out an entry with an error. */
  tolerant?: boolean;
}

export interface Page {
  status: number;
  type: string;
  text: string;
  /** For what is no text, in place of `text`. */
  base64?: string;
}

export interface RoutePaths {
  route: string;
  /** False for an endpoint, such as a feed or a picture for social media. */
  isPage: boolean;
  paths: string[] | null;
  error?: string;
}

/** What `server/<entry>` exports. A renderer lives until the next change of the content, because templates keep what they read. */
export interface Renderer {
  root: string;
  /** The paths of the fields of each collection and singleton, for a tap on the page. */
  models: Record<string, string[]>;
  /** Takes the whole content, once. Returns what it left out. */
  open(content: Content): Promise<string[]>;
  /** Changes the content of a renderer that has made no page yet. `null`: the file is gone. */
  change(changes: Record<string, string | null>): Promise<void>;
  render(path: string): Promise<Page>;
  /** The pages and endpoints of the website, with the paths of each. `null`: it takes each address. `error`: why the paths are not known. */
  paths(): Promise<RoutePaths[]>;
  /** The pages with one address, such as the home page and the lists. */
  fixedPages(): string[];
  /** The documents whose page this path can be, the most specific one first. */
  documentsAt(path: string): Array<{ document: string; id: string | null; locale: string | null }>;
}

/** What the renderer needs around it. Every call but `picture` is immediate, because the templates read files so. The project is at `/site`. */
export interface Host {
  exists(path: string): boolean;
  read(path: string): Uint8Array | null;
  list(path: string): string[];
  /** Makes a picture smaller, as `sharp` does for a template. */
  picture(source: string | Uint8Array, change: PictureChange): Uint8Array | null | Promise<Uint8Array | null>;
}

export interface PictureChange {
  width?: number;
  height?: number;
  fit?: string;
  format?: string;
  quality?: number;
}

export { isImage, sizeOf, type ImageSize, type Sharp } from "./sizes.js";

declare global {
  // eslint-disable-next-line no-var
  var micaHost: Host;
}
