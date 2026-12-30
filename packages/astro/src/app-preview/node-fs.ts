/** `node:fs` for the templates: the host has the files. The preview writes nothing. */
import "./contract.js";

const text = new TextDecoder();

/** As a `Buffer`, as far as templates use one. */
export class Bytes extends Uint8Array {
  override toString(kind?: string): string {
    if (kind !== "base64") return text.decode(this);
    let raw = "";
    for (let at = 0; at < this.length; at += 8192) raw += String.fromCharCode(...this.subarray(at, at + 8192));
    return btoa(raw);
  }
}

const place = (path: unknown): string => (path instanceof URL ? decodeURIComponent(path.pathname) : String(path));

export const existsSync = (path: unknown): boolean => micaHost.exists(place(path));

export function readFileSync(path: unknown, options?: string | { encoding?: string | null } | null): Bytes | string {
  const found = micaHost.read(place(path));
  if (!found) throw Object.assign(new Error(`ENOENT: no such file or directory, open '${place(path)}'`), { code: "ENOENT" });
  const encoding = typeof options === "string" ? options : options?.encoding;
  return encoding ? text.decode(found) : new Bytes(found);
}
export function readdirSync(path: unknown, options?: string | { withFileTypes?: boolean; recursive?: boolean } | null) {
  const { withFileTypes = false, recursive = false } = typeof options === "object" && options ? options : {};
  const folder = place(path).replace(/\/+$/, "");
  const names = (start: string): string[] =>
    micaHost.list(`${folder}/${start}`.replace(/\/$/, "")).flatMap((name) => [start + name, ...(recursive && statSync(`${folder}/${start}${name}`)!.isDirectory() ? names(`${start}${name}/`) : [])]);
  if (!withFileTypes) return names("");
  return names("").map((name) => {
    const at = `${folder}/${name}`, end = at.lastIndexOf("/");
    return { name: at.slice(end + 1), parentPath: at.slice(0, end), isFile: () => statSync(at)!.isFile(), isDirectory: () => statSync(at)!.isDirectory(), isSymbolicLink: () => false };
  });
}

export function statSync(path: unknown, options?: { throwIfNoEntry?: boolean }) {
  const at = place(path);
  if (!micaHost.exists(at)) {
    if (options?.throwIfNoEntry === false) return undefined;
    throw Object.assign(new Error(`ENOENT: no such file or directory, stat '${at}'`), { code: "ENOENT" });
  }
  const found = micaHost.read(at);
  return { size: found?.length ?? 0, isFile: () => found !== null, isDirectory: () => found === null };
}
export const stat = async (path: unknown) => statSync(path);

export const readFile = async (path: unknown, options?: string): Promise<Bytes | string> => readFileSync(path, options);
export const readdir = async (path: unknown, options?: Parameters<typeof readdirSync>[1]) => readdirSync(path, options);
export const access = async (path: unknown): Promise<void> => void readFileSync(path);

const no = (name: string) => () => {
  throw new Error(`The preview cannot use node:fs (${name}).`);
};
export const constants = {};
export const writeFileSync = no("writeFileSync"), mkdirSync = no("mkdirSync"), lstatSync = statSync, rmSync = no("rmSync"), realpathSync = no("realpathSync");
export const renameSync = no("renameSync"), unlinkSync = no("unlinkSync"), utimesSync = no("utimesSync"), createReadStream = no("createReadStream"), createWriteStream = no("createWriteStream");
export const lstat = no("lstat"), link = no("link"), mkdir = no("mkdir"), open = no("open"), realpath = no("realpath"), rename = no("rename"), rm = no("rm"), rmdir = no("rmdir");
export const unlink = no("unlink"), writeFile = no("writeFile"), copyFile = no("copyFile"), cpSync = no("cpSync"), copyFileSync = no("copyFileSync");
export const promises = { readFile, readdir, access, stat };
export default { existsSync, readFileSync, readdirSync, statSync, lstatSync, promises };
