/** `node:path` for the templates, with the paths of the project at `/site`: always with `/`. */

export function normalize(path: string): string {
  const isAbsolute = path.startsWith("/");
  const out: string[] = [];
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === ".." && out.length > 0 && out.at(-1) !== "..") out.pop();
    else if (part !== ".." || !isAbsolute) out.push(part);
  }
  const end = path.endsWith("/") && out.length > 0 ? "/" : "";
  return (isAbsolute ? "/" : "") + out.join("/") + end || (path.endsWith("/") && path ? "./" : ".");
}
export const join = (...parts: string[]): string => normalize(parts.filter(Boolean).join("/"));
export const resolve = (...parts: string[]): string =>
  normalize(parts.reduce((all, part) => (part.startsWith("/") ? part : `${all}/${part}`), "/site")).replace(/(?<=.)\/$/, "");
export function dirname(path: string): string {
  const at = path.lastIndexOf("/");
  return at < 0 ? "." : at === 0 ? "/" : path.slice(0, at);
}
export function basename(path: string, end = ""): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  return end && name.endsWith(end) ? name.slice(0, -end.length) : name;
}
export function extname(path: string): string {
  const name = basename(path);
  const at = name.lastIndexOf(".");
  return at > 0 ? name.slice(at) : "";
}
export const isAbsolute = (path: string): boolean => path.startsWith("/");
export function relative(from: string, to: string): string {
  const a = resolve(from).split("/").filter(Boolean);
  const b = resolve(to).split("/").filter(Boolean);
  let same = 0;
  while (same < a.length && a[same] === b[same]) same++;
  return [...a.slice(same).map(() => ".."), ...b.slice(same)].join("/");
}
export function parse(path: string) {
  const base = basename(path);
  const ext = extname(path);
  return { root: isAbsolute(path) ? "/" : "", dir: dirname(path), base, ext, name: basename(path, ext) };
}
export const format = ({ dir, base }: { dir: string; base: string }): string => join(dir, base);
export const sep = "/";
export const delimiter = ":";
export const matchesGlob = (): boolean => false;
export const toNamespacedPath = (path: string): string => path;
export const posix = { normalize, join, resolve, dirname, basename, extname, isAbsolute, relative, parse, format, sep, delimiter };
export const win32 = posix;
export default posix;
