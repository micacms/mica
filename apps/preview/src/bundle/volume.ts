/** The bundle that Mica put on its volume (`preview-bundle.ts` of the self-hosted Mica): `preview/current.json` names its folder. */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { FORMAT, type Manifest } from "@micacms/astro/app-preview/contract";

import type { Bundle } from "./renderer.js";

function named(volume: string, key: "commit" | "before"): string | null {
  try {
    const commit = (JSON.parse(readFileSync(join(volume, "preview/current.json"), "utf8")) as Record<string, unknown>)[key];
    return typeof commit === "string" && /^[0-9a-f]{40,64}$/.test(commit) ? commit : null;
  } catch {
    return null;
  }
}

/** The commit of the newest bundle, or null for a website without one. */
export const newestCommit = (volume: string): string | null => named(volume, "commit");
/** The commit of the bundle that ran when the newest one came. */
export const commitBefore = (volume: string): string | null => named(volume, "before");

export function openBundle(volume: string, commit: string): Bundle {
  const folder = join(volume, "preview", commit);
  const manifest = JSON.parse(readFileSync(join(folder, "manifest.json"), "utf8")) as Manifest;
  if (manifest.format !== FORMAT) {
    throw new Error(
      manifest.format > FORMAT
        ? "The templates come from a newer Mica than this preview. Update the images of Mica and of the preview."
        : "The templates come from an older Mica than this preview. Update @micacms/astro in the website, and run `npx mica preview push` again.",
    );
  }
  return { commit, folder, manifest };
}
