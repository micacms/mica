/**
 * @micacms/astro/app-preview — the website's templates as a bundle that makes preview pages without a dev server.
 *
 * `mica preview build` and `mica preview push` of `@micacms/editor` call it. The website only has `micaPreview()` in its
 * Astro config: its options `hosts`, `integrations` and `model` are for the bundle too.
 */

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";

import type { Manifest } from "./contract.js";

export { branchToPush, pushBundle, type PushedBundle } from "./push.js";

/** In `node_modules`: Git and Tailwind look into no folder there. */
const PLACE = "node_modules/.mica";

export interface BuiltBundle {
  folder: string;
  /** The pages that do not work, one for each route, with the reason. */
  problems: string[];
}

/** Builds the bundle of the Astro project in `project`, into its `node_modules`. It throws when Astro cannot build the templates. */
export function buildBundle(project: string): BuiltBundle {
  const website = ["mjs", "js", "ts", "mts", "cjs", "cts"].map((extension) => `astro.config.${extension}`).find((name) => existsSync(join(project, name)));
  if (!website) throw new Error(`There is no astro.config in ${project}.`);
  const astro = astroOf(project);
  // Astro takes its config only from a file. This one is the website's own, changed for the bundle.
  const config = join(project, PLACE, "preview.config.mjs");
  const folder = join(project, PLACE, "preview-bundle");
  mkdirSync(dirname(config), { recursive: true });
  const from = JSON.stringify(new URL("./config.js", import.meta.url).href);
  writeFileSync(config, `import { appPreviewConfig } from ${from};\nimport website from "../../${website}";\nexport default appPreviewConfig(website, ${JSON.stringify({ out: folder })});\n`);
  const { status } = spawnSync(process.execPath, [join(astro, "bin/astro.mjs"), "build", "--config", relative(project, config)], { cwd: project, stdio: "inherit" });
  if (status !== 0) throw new Error("Astro could not build the templates. Its messages are above.");
  const { problems } = JSON.parse(readFileSync(join(folder, "manifest.json"), "utf8")) as Manifest;
  return { folder, problems };
}

/** The folder of the website's Astro. Before 7.4, a build cannot give the templates without the pages. */
function astroOf(project: string): string {
  let manifest: string;
  try {
    manifest = createRequire(join(project, "package.json")).resolve("astro/package.json");
  } catch {
    throw new Error(`Astro is not installed in ${project}. Install the packages of the project first, such as with \`npm ci\`.`);
  }
  const { version } = JSON.parse(readFileSync(manifest, "utf8")) as { version: string };
  const [major = 0, minor = 0] = version.split(".").map(Number);
  if (major < 7 || (major === 7 && minor < 4)) throw new Error(`This preview needs Astro 7.4 or newer, and the website has Astro ${version}. Update Astro first.`);
  return dirname(manifest);
}
