/** What the app does for the renderer. Every call is immediate, because the templates read files so. */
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

declare global {
  // eslint-disable-next-line no-var
  var micaHost: Host;
}

export {};
