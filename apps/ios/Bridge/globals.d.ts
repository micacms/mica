/** What Sources/MicaContent/Engine.swift adds to the JavaScript engine of iOS. */
declare class TextDecoder {
  constructor(label?: string, options?: { fatal?: boolean });
  decode(bytes: Uint8Array, options?: { stream?: boolean }): string;
}

/** What Swift gives: the files of the content folder. */
declare const native: {
  read(path: string): string | null;
  list(path: string): Array<{ name: string; type: "file" | "directory" }>;
  exists(path: string): boolean;
  /** The folders and documents of these parts, as `path\0stamp\0…`. A folder has no stamp. The stamp of a file changes with it. */
  look(parts: string[]): string;
  /** Reads these files at the same time, so that `read` has them at once. */
  fetch(paths: string[]): void;
};

/** The version of the core, which scripts/bundle.sh sets. */
declare const MICA_VERSION: string;
