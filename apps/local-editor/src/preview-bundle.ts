/**
 * `mica preview build` and `mica preview push`: the templates of the website as a bundle, for a preview without a dev
 * server (ADR 60). The code that builds it is in the website's `@micacms/astro`, which knows the website's Astro.
 */

import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { astroProjectRoot } from "./astro-dev.js";

/** What this command uses of `@micacms/astro/app-preview`: the editor does not depend on that package. */
interface Bundler {
  buildBundle(project: string): { folder: string; problems: string[] };
  branchToPush(content: string, named?: string): string;
  pushBundle(folder: string, content: string, branch: string): { ref: string; commit: string; isNew: boolean };
}

/** Builds the bundle, and pushes it with the step `push`. Returns what to tell the person. It throws when a page does not work, as `astro build` does. */
export async function previewBundle(options: { step: "build" | "push"; content: string; branch?: string; allowProblems?: boolean }): Promise<string> {
  const project = astroProjectRoot(options.content);
  if (!project) throw new Error(`There is no Astro project at or above ${options.content}.`);
  const { buildBundle, branchToPush, pushBundle } = await bundlerOf(project);
  const branch = options.step === "push" ? branchToPush(options.content, options.branch) : null;
  const { folder, problems } = buildBundle(project);
  if (problems.length > 0 && !options.allowProblems) {
    throw new Error(`${problems.length === 1 ? "One page does" : `${problems.length} pages do`} not work in the preview: see above.${branch ? " Nothing was pushed." : ""} Repair the templates, or use --allow-problems.`);
  }
  if (!branch) return `The templates are ready for the preview, in ${path.relative(process.cwd(), folder)}. They hold no pages, so Astro reports 0 pages.`;
  const { ref, commit, isNew } = pushBundle(folder, options.content, branch);
  if (!isNew) return `The templates did not change: ${ref} has them already, as ${commit.slice(0, 12)}.`;
  return `The templates are at ${ref}, as ${commit.slice(0, 12)}. Mica and the iPhone app show them for the branch ${branch} after their next sync.`;
}

async function bundlerOf(project: string): Promise<Bundler> {
  let file: string;
  try {
    file = createRequire(path.join(project, "package.json")).resolve("@micacms/astro/app-preview");
  } catch {
    throw new Error(`The project in ${project} has no @micacms/astro that can build a preview bundle. Install the version of this command.`);
  }
  return (await import(pathToFileURL(file).href)) as Bundler;
}
