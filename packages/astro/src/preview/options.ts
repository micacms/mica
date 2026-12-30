import type { AstroIntegration } from "astro";

/** For the bundle of the templates (`mica preview`), which makes the pages of the preview without a dev server. */
export interface BundleOptions {
  /** Hosts that the pages can use in the preview, such as `https://tiles.example.com` for a map. All other hosts stay closed. */
  hosts?: string[];
  /** The names of the integrations that the pages need. The ones for islands, MDX and Markdoc run without it, and all others do not run. */
  integrations?: string[];
  /** The file with `export const site = defineSite(…)`, from the project. Default: `src/mica.ts`. */
  model?: string;
}

const NAME = "@micacms/astro/preview";
/** Astro gives an integration no place for its options, so they are beside its hooks. */
type WithOptions = AstroIntegration & { bundle?: BundleOptions };

export const withOptions = (hooks: AstroIntegration["hooks"], bundle: BundleOptions): AstroIntegration => ({ name: NAME, hooks, bundle }) as WithOptions;

/** The options of `micaPreview()` in the config of a website. */
export const optionsOf = (integrations: Array<AstroIntegration | false | null | undefined>): BundleOptions =>
  (integrations.find((one) => one && one.name === NAME) as WithOptions | undefined)?.bundle ?? {};
