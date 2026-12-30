import { spawnSync } from "node:child_process";
import { statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** The top folder of the repository of each project: with several projects in one, the packages can be there. */
const tops = new Map<string, string>();
function topOf(project: string): string {
  let top = tops.get(project);
  if (top === undefined) {
    top = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd: project, encoding: "utf8" }).stdout?.trim() ?? "";
    tops.set(project, top);
  }
  return top;
}

/** Code with `/site` in place of the folder of the project: the templates run on other computers, where the project is there. The rest of its repository is at `/repository`. */
export function withoutFolder(code: string, project: string): string {
  const inside = replaced(code, project, "/site");
  const top = topOf(project);
  return top ? replaced(inside, top, "/repository") : inside;
}

function replaced(code: string, place: string, name: string): string {
  const folder = place.replace(/[\\/]+$/, "").replaceAll("\\", "/");
  // Only the path of a file that is there: with a project at `/app`, a link to `/app/` is an address of the website.
  const paths = new RegExp(`(?<=["'\`])${folder.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/([^"'\`?\\n]+)`, "g");
  return code
    .replaceAll(`${pathToFileURL(folder).href}/`, `file://${name}/`)
    .replace(paths, (all, path: string) => (statSync(join(folder, path), { throwIfNoEntry: false })?.isFile() ? `${name}/${path}` : all));
}
