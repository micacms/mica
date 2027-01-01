/** `node:fs` for the runtime's Git functions: they look at the files of the content, which are in memory. */

import { CONTENT, type Memory } from "../memory.ts";

let memory: Memory | null = null;
/** Says where the files are, before the runtime asks. */
export const mount = (files: Memory): void => void (memory = files);

const inContent = (path: string): string => (path.startsWith(`${CONTENT}/`) ? path.slice(CONTENT.length + 1) : "");
const missing = (path: string): Error => Object.assign(new Error(`ENOENT: ${path}`), { code: "ENOENT" });

export const existsSync = (path: string): boolean => memory?.now.has(inContent(path)) ?? false;
export async function stat(path: string): Promise<{ mtime: Date }> {
  const found = memory?.now.get(inContent(path));
  if (!found) throw missing(path);
  return { mtime: new Date(found.modifiedAt) };
}
export async function rm(path: string): Promise<void> {
  await memory?.write([{ type: "delete", path: inContent(path) }]);
}
/** The files in memory have no folders of their own. */
export async function rmdir(): Promise<void> {}
export const realpath = async (path: string): Promise<string> => path;
export const realpathSync = (path: string): string => path;

const no = (name: string) => (): never => {
  throw new Error(`The demo has no ${name}.`);
};
/** Only for the version of the runtime, which it reads from its own `package.json`. */
export const readFileSync = (): string => JSON.stringify({ version: MICA_VERSION });
export const createReadStream = no("createReadStream"), createWriteStream = no("createWriteStream");
export const copyFile = no("copyFile"), mkdir = no("mkdir"), open = no("open"), readdir = no("readdir"), readFile = no("readFile"), rename = no("rename"), writeFile = no("writeFile");
export default { existsSync, readFileSync };
