/**
 * Loads the server entry points of the plugins that the model names (decision
 * record 47). A plugin that cannot load is off: Mica starts, and the log and
 * the System page say why. A plugin runs in Mica's process, so Mica shows its
 * declared hosts and variables, and does not enforce them.
 */

import { readdir, readFile, realpath, stat } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

import type { Plugin, PluginDeclaration } from "@micacms/core";

import type { Logger } from "./lib/logger.js";

/** Where the packages of the plugins are. */
export type PluginSource =
  /** The image: the packages in `<path>/node_modules` that `MICA_PLUGINS` permits. A native module there refuses them all. */
  | { kind: "folder"; path: string; permitted: readonly string[] }
  /** The local editor: the project's own packages, found as Node finds them from `path`. */
  | { kind: "project"; path: string };

export type PluginState = "loaded" | "not-permitted" | "not-installed" | "failed";

/** A plugin that the model names, as the System page and the CLI show it. It never holds the value of a variable. */
export interface PluginStatus {
  name: string;
  package: string;
  state: PluginState;
  /** The installed version, or null when the package is not installed. */
  version: string | null;
  /** From the declaration: empty when Mica could not read it. */
  hosts: string[];
  /** From the declaration, each with whether it is set. */
  env: Array<{ name: string; set: boolean }>;
  provides: string[];
  /** Why the plugin is not loaded, or null when it is. */
  problem: string | null;
}

/** The exports of a plugin's server entry point. The hook types give them a shape. */
export type PluginServer = Readonly<Record<string, unknown>>;

/** The plugins of one model. */
export interface LoadedPlugins {
  /** One for each plugin that the model names, in the order of the model. */
  statuses: PluginStatus[];
  /** The server entry point of each loaded plugin, by its name. */
  servers: ReadonlyMap<string, PluginServer>;
  /** The packages that the operator permits, or null when the project's own packages are permitted. */
  permitted: readonly string[] | null;
}

export type PluginLoader = (plugins: readonly Plugin[]) => Promise<LoadedPlugins>;

export interface PluginLoaderOptions {
  /** Without a source, Mica loads no plugin. */
  source: PluginSource | null;
  env?: NodeJS.ProcessEnv;
  logger?: Logger;
}

/** The plugins of a model when nothing loads them. */
export function pluginsOff(plugins: readonly Plugin[] = []): LoadedPlugins {
  return {
    statuses: plugins.map((plugin) => notLoaded(plugin, "not-permitted", "This Mica loads no plugins.")),
    servers: new Map(),
    permitted: [],
  };
}

/** Loads the plugins of a model each time that it is called: once at the start, and again for each new model. */
export function createPluginLoader(options: PluginLoaderOptions): PluginLoader {
  const { source, logger } = options;
  const env = options.env ?? process.env;
  if (!source) return async (plugins) => pluginsOff(plugins);

  // The image's folder does not change while Mica runs: one look is enough.
  let native: Promise<string | null> | null = null;

  return async (plugins) => {
    const statuses: PluginStatus[] = [];
    const servers = new Map<string, PluginServer>();
    for (const plugin of plugins) {
      let status: PluginStatus;
      if (source.kind === "folder" && !source.permitted.includes(plugin.package)) {
        status = notLoaded(plugin, "not-permitted", `MICA_PLUGINS does not permit the package ${plugin.package}.`);
      } else {
        const found = source.kind === "folder" ? await (native ??= nativeModule(source.path)) : null;
        status = found
          ? notLoaded(plugin, "failed", `The plugin folder has a native module, ${found}. Mica does not load native modules.`)
          : await load(plugin, source, env, servers);
      }
      statuses.push(status);
      log(logger, status);
    }
    return { statuses, servers, permitted: source.kind === "folder" ? source.permitted : null };
  };
}

async function load(plugin: Plugin, source: PluginSource, env: NodeJS.ProcessEnv, servers: Map<string, PluginServer>): Promise<PluginStatus> {
  const dir = await packageDir(plugin.package, source);
  if (!dir) {
    const where = source.kind === "folder" ? `${join(source.path, "node_modules")}` : "the project";
    return notLoaded(plugin, "not-installed", `The package ${plugin.package} is not installed in ${where}.`);
  }

  let manifest: Record<string, unknown>;
  try {
    manifest = JSON.parse(await readFile(join(dir, "package.json"), "utf8")) as Record<string, unknown>;
  } catch (error) {
    return notLoaded(plugin, "failed", `The package.json of ${plugin.package} cannot be read: ${(error as Error).message}`);
  }
  const version = typeof manifest["version"] === "string" ? manifest["version"] : null;
  const failed = (problem: string) => ({ ...notLoaded(plugin, "failed", problem), version });

  const entry = serverEntry(dir, manifest);
  if (!entry) return failed(`The package ${plugin.package} has no "./server" entry point.`);

  let server: PluginServer;
  try {
    server = (await import(pathToFileURL(entry).href)) as PluginServer;
  } catch (error) {
    return failed(`The server entry point of ${plugin.package} did not load: ${(error as Error).message}`);
  }

  const declaration = server["declaration"];
  const problem = declarationProblem(declaration, plugin.name);
  if (problem) return failed(`The declaration of ${plugin.package} ${problem}.`);
  if ((declaration as PluginDeclaration).provides.includes("issues") && typeof server["issues"] !== "function") {
    return failed(`The declaration of ${plugin.package} provides "issues", but its server entry point has no \`issues\` function.`);
  }
  const { hosts, provides } = declaration as PluginDeclaration;
  const variables = (declaration as PluginDeclaration).env.map((name) => ({ name, set: (env[name] ?? "") !== "" }));
  const status: PluginStatus = { name: plugin.name, package: plugin.package, state: "loaded", version, hosts, env: variables, provides, problem: null };

  const missing = variables.filter((variable) => !variable.set).map((variable) => variable.name);
  if (missing.length > 0) {
    return { ...status, state: "failed", problem: `It needs environment variables that are not set: ${missing.join(", ")}.` };
  }
  servers.set(plugin.name, server);
  return status;
}

/** One line about a plugin for a CLI: what it is and does when it is loaded, else why it is not. */
export function describePlugin(status: PluginStatus): string {
  if (status.state !== "loaded") return status.problem ?? status.state;
  const or = (items: string[], none: string) => (items.length > 0 ? items.join(", ") : none);
  return (
    `${status.package} ${status.version ?? "(no version)"}; calls ${or(status.hosts, "no hosts")}; ` +
    `reads ${or(status.env.map((variable) => variable.name), "no variables")}; provides ${or(status.provides, "nothing")}`
  );
}

function notLoaded(plugin: Plugin, state: Exclude<PluginState, "loaded">, problem: string): PluginStatus {
  return { name: plugin.name, package: plugin.package, state, version: null, hosts: [], env: [], provides: [], problem };
}

function log(logger: Logger | undefined, status: PluginStatus): void {
  const fields = { name: status.name, package: status.package, version: status.version };
  if (status.state === "loaded") {
    logger?.info("Plugin loaded", { ...fields, hosts: status.hosts.join(", "), env: status.env.map((variable) => variable.name).join(", ") });
  } else if (status.state === "not-permitted") {
    logger?.warn("Plugin not loaded", { ...fields, problem: status.problem });
  } else {
    logger?.error("Plugin not loaded", { ...fields, problem: status.problem });
  }
}

/** The package's folder: in the image only in the plugin folder, in a project also in a parent's `node_modules`, as Node looks. */
async function packageDir(name: string, source: PluginSource): Promise<string | null> {
  for (let dir = resolve(source.path); ; dir = dirname(dir)) {
    const candidate = join(dir, "node_modules", name);
    if (await isFile(join(candidate, "package.json"))) return realpath(candidate);
    if (source.kind === "folder" || dirname(dir) === dir) return null;
  }
}

// The conditions of an `import` in Node, in the order of the package's `exports`.
const CONDITIONS = new Set(["node", "import", "default"]);

/** The file of the `./server` export, inside the package's folder; null without one. */
function serverEntry(dir: string, manifest: Record<string, unknown>): string | null {
  const exports = manifest["exports"];
  if (exports === null || typeof exports !== "object" || Array.isArray(exports)) return null;
  const target = exportTarget((exports as Record<string, unknown>)["./server"]);
  if (!target?.startsWith("./")) return null;
  const file = resolve(dir, target);
  return file.startsWith(dir + sep) ? file : null;
}

function exportTarget(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(exportTarget).find((target) => target !== null) ?? null;
  if (value === null || typeof value !== "object") return null;
  for (const [condition, target] of Object.entries(value)) {
    const found = CONDITIONS.has(condition) ? exportTarget(target) : null;
    if (found) return found;
  }
  return null;
}

function declarationProblem(value: unknown, name: string): string | null {
  if (value === null || typeof value !== "object") return "is missing: the server entry point has no `declaration` export";
  const declaration = value as Record<string, unknown>;
  if (declaration["name"] !== name) return `has the name "${String(declaration["name"])}", but the model names the plugin "${name}"`;
  for (const key of ["hosts", "env", "provides"]) {
    const list = declaration[key];
    if (!Array.isArray(list) || !list.every((item) => typeof item === "string")) return `has a \`${key}\` that is not a list of strings`;
  }
  return null;
}

/** The first native module in the folder, relative to it, or null. */
async function nativeModule(folder: string): Promise<string | null> {
  try {
    const entries = await readdir(folder, { recursive: true, withFileTypes: true });
    const found = entries.find((entry) => entry.isFile() && entry.name.endsWith(".node"));
    return found ? relative(folder, join(found.parentPath, found.name)) : null;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}
