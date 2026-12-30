import { statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** Code with `/site` in place of the folder of the project: the templates run on other computers, where the project is there. */
export function withoutFolder(code: string, project: string): string {
  const folder = project.replace(/[\\/]+$/, "").replaceAll("\\", "/");
  // Only the path of a file that is there: with a project at `/app`, a link to `/app/` is an address of the website.
  const paths = new RegExp(`(?<=["'\`])${folder.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/([^"'\`?\\n]+)`, "g");
  return code
    .replaceAll(`${pathToFileURL(folder).href}/`, "file:///site/")
    .replace(paths, (all, path: string) => (statSync(join(folder, path), { throwIfNoEntry: false })?.isFile() ? `/site/${path}` : all));
}
