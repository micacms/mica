/** What Sources/MicaContent/Engine.swift adds to the JavaScript engine of iOS. */
declare class TextDecoder {
  constructor(label?: string, options?: { fatal?: boolean });
  decode(bytes: Uint8Array, options?: { stream?: boolean }): string;
}
