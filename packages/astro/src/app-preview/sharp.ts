/** `sharp` for the templates that make a picture themselves. The app does the work, as far as it can. */

import "./host.js";
import type { PictureChange } from "./host.js";
import { sizes } from "./content.js";
import { Bytes } from "./node-fs.js";

type Input = string | Uint8Array | object;

class Picture {
  readonly #change: PictureChange = {};
  constructor(readonly input: Input) {}

  resize(width?: number | { width?: number; height?: number; fit?: string } | null, height?: number | null, options?: { fit?: string }): this {
    const all = typeof width === "object" && width !== null ? width : { ...(width ? { width } : {}), ...(height ? { height } : {}), ...options };
    if (all.width) this.#change.width = all.width;
    if (all.height) this.#change.height = all.height;
    this.#change.fit = all.fit ?? "cover";
    return this;
  }
  #as(format: string, options?: { quality?: number }): this {
    this.#change.format = format;
    if (options?.quality) this.#change.quality = options.quality;
    return this;
  }
  webp = (options?: { quality?: number }): this => this.#as("webp", options);
  avif = (options?: { quality?: number }): this => this.#as("avif", options);
  jpeg = (options?: { quality?: number }): this => this.#as("jpeg", options);
  png = (): this => this.#as("png");
  toFormat = (format: string, options?: { quality?: number }): this => this.#as(format, options);
  /** A photo is always upright here. */
  rotate = (): this => this;

  async toBuffer(): Promise<Bytes> {
    const { input } = this;
    const made = typeof input === "string" || input instanceof Uint8Array ? await micaHost.picture(input, this.#change) : null;
    if (!made) throw new Error("The preview in the app cannot make this picture.");
    return new Bytes(made);
  }
  async metadata() {
    const known = typeof this.input === "string" ? sizes.get(this.input.replace(/^\/site\//, "")) : undefined;
    return known ?? {};
  }
  composite(): never {
    throw new Error("The preview in the app cannot put pictures together.");
  }
}

const sharp = Object.assign((input: Input): Picture => new Picture(input), {
  strategy: { attention: "attention", entropy: "entropy" },
  fit: { cover: "cover", contain: "contain", fill: "fill", inside: "inside", outside: "outside" },
  cache() {},
  concurrency() {},
});
export default sharp;
