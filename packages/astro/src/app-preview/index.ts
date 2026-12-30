/**
 * @micacms/astro/app-preview — the website's templates as a bundle that the iPhone app runs, for a preview without a server.
 *
 *   // astro.app-preview.config.mjs, beside the website's own config
 *   import { appPreviewConfig } from "@micacms/astro/app-preview";
 *   import website from "./astro.config.mjs";
 *   export default appPreviewConfig(website);
 *
 * Then `astro build --config astro.app-preview.config.mjs`. The build renders no page. It writes:
 * - `server/`: the templates as JavaScript for a web view (`entry.ts` is its start);
 * - `client/`: the styles, scripts and fonts of the pages, and `public/`;
 * - `files/`: the other files of the project that a template reads;
 * - `others.txt`: the collections that Mica does not edit, `sizes.json`: the sizes of the images;
 * - `manifest.json`: what the app must know.
 *
 * The app adds the content, so that a change of a text needs no new bundle. A change of a template or of the model does.
 */

import { cp, mkdir, readFile, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { builtinModules, createRequire } from "node:module";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import type { AstroConfig, AstroIntegration, AstroUserConfig } from "astro";

import { annotateFields, placesFields, type ParseAstro } from "../preview/fields.js";
import { IMPORTED } from "./contract.js";
import { namesOf } from "./imported.js";
import type { Facts } from "./finish.js";

export interface AppPreviewOptions {
  /** The folder of the bundle, from the project. */
  out?: string;
  /** The file with `export const site = defineSite(…)`, from the project. */
  model?: string;
  /** Hosts that the pages can use in the app, such as the one of a map. All other hosts stay closed. */
  hosts?: string[];
  /** The integrations of the website that its pages need, such as a framework for islands, by name. The others do not run. */
  keep?: string[];
}

const here = (name: string): string => fileURLToPath(new URL(`${name}.js`, import.meta.url));
const require = createRequire(import.meta.url);
const NODE = new Set(builtinModules);
const isPages = (environment: { name: string }): boolean => environment.name === "prerender";

/** The config for the bundle, from the one of the website. */
export function appPreviewConfig(website: AstroUserConfig, options: AppPreviewOptions = {}): AstroUserConfig {
  const keep = new Set(options.keep ?? []);
  const all = ([website.integrations ?? []] as unknown[]).flat(5) as Array<AstroIntegration | false | null | undefined>;
  const kept = all.filter((one): one is AstroIntegration => !!one && (keep.has(one.name) || /^@astrojs\/(vue|react|preact|svelte|solid-js|alpinejs|mdx|markdoc)$/.test(one.name)));
  return {
    ...website,
    // Astro puts its files here first, and `appPreview` copies what the app needs.
    outDir: "node_modules/.mica-app-preview",
    integrations: [...kept, appPreview(options)],
    image: { ...website.image, service: { entrypoint: here("image-service") } },
  };
}

/** Makes the bundle in place of the pages. */
function appPreview(options: AppPreviewOptions = {}): AstroIntegration {
  let config: AstroConfig;
  const project = () => fileURLToPath(config.root);
  const out = () => join(project(), options.out ?? "dist-app-preview");
  const model = () => join(project(), options.model ?? "src/mica.ts");
  return {
    name: "@micacms/astro/app-preview",
    hooks: {
      "astro:config:setup": ({ command, updateConfig, injectScript, logger }) => {
        if (command !== "build") return;
        const parse = parser(logger.warn.bind(logger));
        injectScript("page", `import { startPage } from ${JSON.stringify(here("page"))};\nstartPage();`);
        updateConfig({
          vite: {
            environments: {
              prerender: {
                resolve: { noExternal: true, conditions: ["worker", "browser", "module", "import", "default"] },
                build: { minify: true },
              },
            },
            plugins: [entry(model), content(), imports(project), node(), noSharp(), noSecrets(), ...(parse ? [fields(parse)] : [])],
          } as never,
        });
      },
      "astro:config:done": ({ config: done }) => {
        config = done;
      },
      "astro:build:start": ({ setPrerenderer }) => {
        setPrerenderer((_, { outputDirectories }) => ({
          name: "@micacms/astro/app-preview",
          async getStaticPaths() {
            await rm(out(), { recursive: true, force: true });
            await mkdir(out(), { recursive: true });
            await cp(outputDirectories.prerender, join(out(), "server"), { recursive: true });
            return { paths: [] } as never;
          },
          render: () => {
            throw new Error("The bundle for the app has no pages.");
          },
        }));
      },
      "astro:build:done": async ({ dir }) => {
        await cp(dir, join(out(), "client"), { recursive: true });
        await rm(dir, { recursive: true, force: true });
        const facts: Facts = {
          out: out(),
          project: project(),
          store: join(fileURLToPath(config.cacheDir), "data-store.json"),
          astro: astro(),
          site: config.site ?? "",
          hosts: options.hosts ?? [],
        };
        // In a process of its own: it runs the templates as the app does, and Vite has closed what loaded this file.
        const { status } = spawnSync(process.execPath, [here("finish"), JSON.stringify(facts)], { stdio: "inherit" });
        if (status !== 0) throw new Error("The bundle for the app is not complete.");
      },
    },
  };
}

const astro = (): string => dirname(require.resolve("astro/package.json"));

function parser(warn: (text: string) => void): ParseAstro | null {
  for (const from of [join(astro(), "package.json"), import.meta.url]) {
    try {
      const { parse } = createRequire(from)("@astrojs/compiler-rs") as { parse?: ParseAstro };
      if (typeof parse === "function" && placesFields(parse)) return parse;
    } catch {
      // Not there: try the next one.
    }
  }
  warn("Astro's parser is missing or places fields wrong, so dates, numbers and options cannot be tapped.");
  return null;
}

const isTemplate = (id: string): boolean => id.endsWith(".astro") && !id.includes("/node_modules/");

/** The fields that an element of a template reads, for a tap on a date or a number. */
const fields = (parse: ParseAstro) => ({
  name: "mica:app-fields",
  enforce: "pre" as const,
  load: async (id: string) => (isTemplate(id) ? annotateFields(await readFile(id, "utf8"), parse) : null),
});

const entry = (model: () => string) => ({
  name: "mica:app-entry",
  enforce: "pre" as const,
  applyToEnvironment: isPages,
  resolveId(id: string, importer: string | undefined) {
    if (id === "astro/entrypoints/prerender") return here("entry");
    if (id === "mica:model") return model();
    if (id === "mica:route-cache") return join(astro(), "dist/core/render/route-cache.js");
    if (id === "sharp") return here("sharp");
    if (id === "devalue" && importer === here("entry")) return createRequire(join(astro(), "package.json")).resolve("devalue");
    return undefined;
  },
});

/** The content and the images come from the app, not from the build. */
const content = () => ({
  name: "mica:app-content",
  enforce: "pre" as const,
  applyToEnvironment: isPages,
  // Astro's own plugins resolve these first, so their code changes after the load.
  transform(_: string, id: string) {
    const from = (name: string) => ({ code: `export { ${name} as default } from ${JSON.stringify(here("content"))};`, map: null });
    if (id.endsWith("astro:data-layer-content")) return from("store");
    return /asset-imports|content-assets\.mjs/.test(id) ? from("images") : undefined;
  },
});

const IMPORT = "\0mica-import:";
/** Whether a file is in a content root: a folder around it has the schema of Mica. */
function inContent(file: string, project: string): boolean {
  for (let at = dirname(file); at.startsWith(project) && at !== dirname(at); at = dirname(at)) if (existsSync(join(at, ".mica/schema.json"))) return true;
  return false;
}

/** The JSON files of the content that code imports itself, such as the words of a filter. They come from the app too, for the templates and for the scripts of a page. */
const imports = (project: () => string) => ({
  name: "mica:app-imports",
  enforce: "pre" as const,
  async resolveId(this: Resolver, id: string, importer: string | undefined) {
    const isBrowser = this.environment.name === "client";
    if (!id.endsWith(".json") || !importer || !(isBrowser || isPages(this.environment))) return undefined;
    const found = await this.resolve(id, importer, { skipSelf: true });
    if (!found || found.external || !found.id.endsWith(".json") || !inContent(found.id, project())) return undefined;
    const path = relative(project(), found.id).split(sep).join("/");
    // Without the end `.json`: Vite reads such a module as JSON.
    return isBrowser ? { id: `${IMPORTED}${path}.js`, external: "absolute" as const } : IMPORT + path.slice(0, -5);
  },
  async load(id: string) {
    if (!id.startsWith(IMPORT)) return undefined;
    const path = `${id.slice(IMPORT.length)}.json`;
    const keys = Object.keys(JSON.parse(await readFile(join(project(), path), "utf8")) as object);
    return [`import { imported } from ${JSON.stringify(here("content"))};`, `const data = imported(${JSON.stringify(path)});`, namesOf(keys)].join("\n");
  },
});
interface Resolver {
  environment: { name: string };
  resolve(id: string, importer: string, options: { skipSelf: boolean }): Promise<{ id: string; external?: unknown } | null>;
}

/** Node's modules: the few functions that a page can use, and a clear error for the others. */
const node = () => ({
  name: "mica:app-node",
  enforce: "pre" as const,
  applyToEnvironment: isPages,
  resolveId(id: string) {
    const name = id.replace(/^node:/, "");
    if (!NODE.has(name)) return undefined;
    if (name === "fs" || name === "path" || name === "crypto") return here(`node-${name}`);
    return name === "fs/promises" ? here("node-fs") : `\0mica-node:${name}`;
  },
  load(id: string) {
    if (!id.startsWith("\0mica-node:")) return undefined;
    const name = id.slice(11);
    const all = Object.keys(process.getBuiltinModule(`node:${name}`) as object).filter((one) => one !== "default" && /^[\w$]+$/.test(one));
    return [
      `const no = (n) => new Proxy(function () {}, { apply() { throw new Error("The preview in the app has no node:${name}." + n); }, construct() { throw new Error("The preview in the app has no node:${name}." + n); } });`,
      ...all.map((one) => `const _${one} = /* @__PURE__ */ no("${one}");`),
      `export { ${all.map((one) => `_${one} as ${one}`).join(", ")} };`,
      `export default /* @__PURE__ */ no("default");`,
    ].join("\n");
  },
});

/** Astro leaves sharp outside a bundle: here it is the stand-in that asks the app. */
const noSharp = () => ({
  name: "mica:app-sharp",
  enforce: "pre" as const,
  applyToEnvironment: isPages,
  transform(code: string, id: string) {
    if (id === here("sharp") || !/["']sharp["']/.test(code)) return undefined;
    return { code: code.replace(/(from\s*|import\s*\(\s*|import\s*)["']sharp["']/g, (_, start: string) => start + JSON.stringify(here("sharp"))), map: null };
  },
});

/** Astro writes the value of a private variable into the templates. A build drops them afterwards, but a bundle goes to other computers: there the variable is not set. */
const noSecrets = () => ({
  name: "mica:app-no-secrets",
  configResolved({ plugins }: { plugins: unknown }) {
    const all = plugins as Array<{ name: string }>;
    const at = all.findIndex(({ name }) => name === "astro:vite-plugin-env");
    if (at < 0) throw new Error("This version of Astro is not known to the preview: its private variables could get into the bundle.");
    all.splice(at, 1);
  },
});
