/** `node:fs` for the templates: the app has the files. The preview writes nothing. */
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
export const readdirSync = (path: unknown): string[] => micaHost.list(place(path));

export const readFile = async (path: unknown, options?: string): Promise<Bytes | string> => readFileSync(path, options);
export const readdir = async (path: unknown): Promise<string[]> => readdirSync(path);
export const access = async (path: unknown): Promise<void> => void readFileSync(path);

const no = (name: string) => () => {
  throw new Error(`The preview in the app has no node:fs.${name}.`);
};
export const constants = {};
export const writeFileSync = no("writeFileSync"), mkdirSync = no("mkdirSync"), statSync = no("statSync"), rmSync = no("rmSync"), realpathSync = no("realpathSync");
export const renameSync = no("renameSync"), unlinkSync = no("unlinkSync"), utimesSync = no("utimesSync"), createReadStream = no("createReadStream"), createWriteStream = no("createWriteStream");
export const lstat = no("lstat"), link = no("link"), mkdir = no("mkdir"), open = no("open"), realpath = no("realpath"), rename = no("rename"), rm = no("rm"), rmdir = no("rmdir");
export const stat = no("stat"), unlink = no("unlink"), writeFile = no("writeFile"), copyFile = no("copyFile"), lstatSync = no("lstatSync"), cpSync = no("cpSync"), copyFileSync = no("copyFileSync");
export const promises = { readFile, readdir, access };
export default { existsSync, readFileSync, readdirSync, promises };
